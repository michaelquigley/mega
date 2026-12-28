#!/usr/bin/env node
// mega claude shim: a policy-free bridge between the mega service
// and the claude agent sdk, speaking one JSON object per line on stdio.
//
//   node shim.mjs run --cwd DIR (--session-id UUID | --resume UUID) --exec PATH
//        [--permission-mode MODE] [--model MODEL] [--effort LEVEL] [--idle]
//   node shim.mjs run-profile --mcp-servers JSON ...as run
//   node shim.mjs models --cwd DIR --exec PATH
//   node shim.mjs messages --session UUID --cwd DIR
//   node shim.mjs list --cwd DIR
//
// run, shim to service:
//   {"type":"event","msg":<sdk message verbatim>}
//   {"type":"request","id":<requestId>,"kind":"permission"|"question","tool":...,"input":{...},...}
//   {"type":"request_resolved","id":...,"outcome":"aborted"}
//   {"type":"answer_accepted","id":...}     the answer reached the waiting request
//   {"type":"answer_rejected","id":...}     no request with that id was waiting
//   {"type":"interrupted","response":{...}}
//   {"type":"permission_mode_set","id":...,"mode":...}            the sdk switched
//   {"type":"permission_mode_set","id":...,"mode":...,"error":...}  it did not
//   {"type":"model_set","id":...,"model":...[,"error":...]}
//   {"type":"effort_set","id":...,"effort":...[,"error":...]}
//   {"type":"mcp_status","id":...,"servers":[...]}  mcpServerStatus(), verbatim
//   {"type":"mcp_status","id":...,"error":...}
//   {"type":"ready","version":...,"model":...}  --idle only: claude answered initialize
//   {"type":"context","totalTokens":N,"maxTokens":N,"percentage":N,
//    "autoCompactThreshold":N,"isAutoCompactEnabled":B}
//        how much of the window the session holds, from getContextUsage's
//        summary: asked at an idle start and after each turn's result
//   {"type":"error","message":...}
//   {"type":"exit","code":N}
// run, service to shim:
//   {"type":"prompt","uuid":...,"text":...}
//   {"type":"answer","id":...,"decision":"allow"|"deny","message":...}
//   {"type":"answer","id":...,"answers":{"<question>":"<label>"}}
//   {"type":"interrupt"}
//   {"type":"set_permission_mode","id":...,"mode":...}
//   {"type":"set_model","id":...,"model":...}
//   {"type":"set_effort","id":...,"effort":...}
//   {"type":"mcp_status","id":...}         the session's MCP servers, as claude reports them
//   {"type":"close"}
//
// the shim decides nothing: every request waits for the service's answer, the
// permission mode is whatever the service passes (the operator's choice), and
// with no --permission-mode the option is left out so claude's own settings
// decide. setting sources stay the default, so approvals reach the operator
// and project settings load as they would in a terminal.
//
// run-profile is run with stdio MCP servers added for this process alone,
// {"mcpServers":{NAME:{...}}}, beside those claude's own settings load.
//
// --idle is a launch with no prompt coming. claude sends no system/init until
// a turn starts, so the shim reports what claude answers without one: its
// version from the initialize reply and the session's model from
// getContextUsage's summary, which runs no turn (capability report, 2.1.318).
//
// the same summary is how much of the window the session holds, and it is
// asked again after each turn's result is relayed, on the session itself: it
// answers in milliseconds, idle or mid-turn, and costs no turn (capability
// report, 2026-11-30). the result is never held back for it, and an answer
// that fails, or comes after contextTimeout or after the exit, is dropped.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export function parseArgs(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) opt[a.slice(2)] = true;
    else { opt[a.slice(2)] = next; i++; }
  }
  return opt;
}

// writer emits one JSON object per line.
function writer(stdout) {
  return obj => stdout.write(JSON.stringify(obj) + '\n');
}

// input is the streaming prompt source the sdk drains; ending it ends the session
// once the cli is idle.
function inputQueue() {
  const queue = [];
  let wake = null;
  let ended = false;
  const poke = () => { if (wake) { const w = wake; wake = null; w(); } };
  return {
    push(msg) { queue.push(msg); poke(); },
    end() { ended = true; poke(); },
    async *iterate() {
      while (true) {
        if (queue.length) { yield queue.shift(); continue; }
        if (ended) return;
        await new Promise(r => { wake = r; });
      }
    },
  };
}

export async function run(opt, sdk, io) {
  const emit = writer(io.stdout);
  const input = inputQueue();
  const pending = new Map(); // requestId -> resolve(answer)
  let q = null;
  let interrupting = Promise.resolve();

  const canUseTool = (toolName, toolInput, o) => new Promise(resolve => {
    const id = o.requestId;
    const kind = toolName === 'AskUserQuestion' ? 'question' : 'permission';
    const onAbort = () => {
      if (!pending.delete(id)) return;
      emit({ type: 'request_resolved', id, outcome: 'aborted' });
      resolve({ behavior: 'deny', message: 'the request was aborted', toolUseID: o.toolUseID });
    };
    pending.set(id, answer => {
      o.signal.removeEventListener('abort', onAbort);
      if (kind === 'question') {
        resolve({ behavior: 'allow', updatedInput: { ...toolInput, answers: answer.answers ?? {} }, toolUseID: o.toolUseID });
      } else if (answer.decision === 'allow') {
        resolve({ behavior: 'allow', updatedInput: toolInput, toolUseID: o.toolUseID });
      } else {
        resolve({ behavior: 'deny', message: answer.message ?? '', toolUseID: o.toolUseID });
      }
    });
    o.signal.addEventListener('abort', onAbort, { once: true });
    emit({
      type: 'request', id, kind, tool: toolName, input: toolInput,
      toolUseId: o.toolUseID, title: o.title, displayName: o.displayName, description: o.description,
      decisionReason: o.decisionReason, blockedPath: o.blockedPath, suggestions: o.suggestions,
    });
    if (o.signal.aborted) onAbort();
  });

  // replayUserMessages stays off: the claude adapter maps every top-level
  // isReplay user message to a native event, as Claude's own echo, never a
  // prompt (mapMessage, internal/harness/claude/mapping.go).
  const options = {
    cwd: opt.cwd,
    pathToClaudeCodeExecutable: opt.exec,
    canUseTool,
    includePartialMessages: true,
    stderr: data => io.stderr.write(data),
  };
  if (typeof opt['permission-mode'] === 'string') options.permissionMode = opt['permission-mode'];
  if (typeof opt.model === 'string') options.model = opt.model;
  if (typeof opt.effort === 'string') options.effort = opt.effort;
  if (opt['session-id']) options.sessionId = opt['session-id'];
  if (opt.resume) options.resume = opt.resume;
  if (opt['mcp-servers']) options.mcpServers = JSON.parse(opt['mcp-servers']).mcpServers;

  // close waits for any interrupt in flight: closing input while a request is
  // still pending keeps the cli alive for minutes (capability report, 2.1.318).
  const close = () => { interrupting.finally(() => input.end()); };

  const lines = createInterface({ input: io.stdin, crlfDelay: Infinity });
  lines.on('line', line => {
    if (!line.trim()) return;
    let m;
    try { m = JSON.parse(line); } catch { emit({ type: 'error', message: 'unreadable input line' }); return; }
    if (m.type === 'prompt') {
      input.push({ type: 'user', message: { role: 'user', content: m.text }, parent_tool_use_id: null, uuid: m.uuid });
    } else if (m.type === 'answer') {
      const deliver = pending.get(m.id);
      if (!deliver) { emit({ type: 'answer_rejected', id: m.id }); return; }
      pending.delete(m.id);
      deliver(m);
      emit({ type: 'answer_accepted', id: m.id });
    } else if (m.type === 'interrupt') {
      if (!q) return;
      interrupting = q.interrupt()
        .then(response => emit({ type: 'interrupted', response: response ?? {} }))
        .catch(e => emit({ type: 'error', message: `interrupt: ${e?.message ?? e}` }));
    } else if (m.type === 'set_permission_mode') {
      // takes effect from the next tool call; a request already pending stays
      // pending (capability report, 2.1.318).
      const reply = { type: 'permission_mode_set', id: m.id, mode: m.mode };
      if (!q) { emit({ ...reply, error: 'no session yet' }); return; }
      q.setPermissionMode(m.mode)
        .then(() => emit(reply))
        .catch(e => emit({ ...reply, error: String(e?.message ?? e) }));
    } else if (m.type === 'set_model' || m.type === 'set_effort') {
      // the operator's choice, applied from the next response.
      const isModel = m.type === 'set_model';
      const reply = isModel ? { type: 'model_set', id: m.id, model: m.model } : { type: 'effort_set', id: m.id, effort: m.effort };
      if (!q) { emit({ ...reply, error: 'no session yet' }); return; }
      const call = isModel ? q.setModel(m.model) : q.applyFlagSettings({ effortLevel: m.effort });
      call.then(() => emit(reply)).catch(e => emit({ ...reply, error: String(e?.message ?? e) }));
    } else if (m.type === 'mcp_status') {
      // relayed as claude answers it; when to ask is the service's call.
      const reply = { type: 'mcp_status', id: m.id };
      if (!q) { emit({ ...reply, error: 'no session yet' }); return; }
      q.mcpServerStatus()
        .then(servers => emit({ ...reply, servers }))
        .catch(e => emit({ ...reply, error: String(e?.message ?? e) }));
    } else if (m.type === 'close') {
      close();
    }
  });
  lines.on('close', close);

  // nothing is relayed after the exit: a context answer that comes later is
  // dropped.
  let exited = false;
  const askContext = () => within(q.getContextUsage({ detail: 'summary' }), contextTimeout)
    .then(usage => { if (!exited) emitContext(emit, usage); }, () => {});

  let code = 0;
  try {
    q = sdk.query({ prompt: input.iterate(), options });
    if (opt.idle) void ready(q, emit);
    for await (const msg of q) {
      emit({ type: 'event', msg });
      if (msg?.type === 'result') void askContext();
    }
  } catch (e) {
    emit({ type: 'error', message: String(e?.message ?? e) });
    code = 1;
  }
  exited = true;
  lines.close();
  emit({ type: 'exit', code });
  return code;
}

// readyTimeout bounds each question ready asks; what is not answered in time
// is reported empty. contextTimeout bounds the ask after a turn's result.
const readyTimeout = 30000;
const contextTimeout = 5000;

// within rejects if p has not settled in ms.
function within(p, ms) {
  return Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error(`no answer within ${ms / 1000}s`)), ms).unref?.())]);
}

// emitContext passes on what of getContextUsage's summary mega shows: the
// total, the window, claude's own percentage, and where it says it will
// compact and whether it will. an answer without a total and a window is
// not passed on.
function emitContext(emit, usage) {
  if (typeof usage?.totalTokens !== 'number' || typeof usage?.maxTokens !== 'number') return;
  const { totalTokens, maxTokens, percentage, autoCompactThreshold, isAutoCompactEnabled } = usage;
  emit({ type: 'context', totalTokens, maxTokens, percentage, autoCompactThreshold, isAutoCompactEnabled });
}

// ready reports an idle session up once claude has answered initialize, with
// its version and the session's model, then how much of the window the
// session holds. the model and the context are a courtesy, empty or left out
// if unanswered; an initialize that fails or times out is reported as an error and
// no ready, so the runtime is never shown started on no answer from claude.
async function ready(q, emit) {
  const bounded = p => within(p, readyTimeout);
  const [init, usage] = await Promise.all([
    bounded(q.initializationResult()).then(r => ({ ok: r ?? {} }), e => ({ error: e })),
    bounded(q.getContextUsage({ detail: 'summary' })).catch(() => ({})),
  ]);
  if (init.error) {
    emit({ type: 'error', message: `idle launch: claude did not answer initialize: ${init.error?.message ?? init.error}` });
    return;
  }
  emit({ type: 'ready', version: init.ok.claude_code_version ?? '', model: usage?.model ?? '' });
  emitContext(emit, usage);
}

// messages prints the session's history as the sdk's reader gives it. a
// message written by no model (message.model "<synthetic>") is either claude's
// own bookkeeping, such as the "No response requested." it writes after an
// interrupted turn, or an api error; the reader drops the transcript's
// isApiErrorMessage and error, which alone tell them apart (capability
// report, 2026-11-15). so those two are read back from the session's
// transcript, by uuid, and passed on as the transcript has them. when the
// transcript cannot be read, nothing is added, and the adapter keeps the
// message a reply.
export async function messages(opt, sdk, io) {
  const emit = writer(io.stdout);
  const list = await sdk.getSessionMessages(opt.session, { dir: opt.cwd });
  const synthetic = list.some(m => m?.message?.model === syntheticModel) ? transcriptFlags(opt.session, opt.cwd, io.env ?? process.env) : new Map();
  for (const m of list) {
    const flags = m?.message?.model === syntheticModel ? synthetic.get(m.uuid) : undefined;
    emit(flags ? { ...m, ...flags } : m);
  }
  return 0;
}

const syntheticModel = '<synthetic>';

// transcriptFlags reads the session's transcript, under claude's config
// directory (CLAUDE_CONFIG_DIR, else ~/.claude), and returns, for each
// message written by no model, its isApiErrorMessage and any error, by uuid,
// as far as the transcript has them.
// the transcript is in the project's folder, named from the checkout's path
// with every other character a dash; a session id is unique, so any project
// folder holding it will do when that one does not.
function transcriptFlags(session, cwd, env) {
  const flags = new Map();
  const projects = join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects');
  const name = `${session}.jsonl`;
  let file = join(projects, cwd.replace(/[^a-zA-Z0-9]/g, '-'), name);
  try {
    if (!existsSync(file)) {
      const dir = readdirSync(projects).find(d => existsSync(join(projects, d, name)));
      if (!dir) return flags;
      file = join(projects, dir, name);
    }
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes(syntheticModel)) continue;
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      if (entry?.message?.model !== syntheticModel || typeof entry.uuid !== 'string') continue;
      // the file is found by its name, which is no proof of what it holds:
      // only this session's entries count.
      if (entry.sessionId !== session) continue;
      // only what the transcript says: a flag that is not a boolean is left
      // out, so the adapter keeps the message a reply.
      const f = {};
      if (typeof entry.isApiErrorMessage === 'boolean') f.isApiErrorMessage = entry.isApiErrorMessage;
      if (entry.error) f.error = entry.error;
      if (Object.keys(f).length > 0) flags.set(entry.uuid, f);
    }
  } catch {
    // unreadable: nothing is added.
  }
  return flags;
}

export async function list(opt, sdk, io) {
  const emit = writer(io.stdout);
  const sessions = await sdk.listSessions({ dir: opt.cwd });
  for (const s of sessions) emit(s);
  return 0;
}

// models answers the model list from an idle session: no prompt is sent, so no
// turn runs and no session is stored (capability report, 2.1.318).
export async function models(opt, sdk, io) {
  const emit = writer(io.stdout);
  let end;
  const closed = new Promise(r => { end = r; });
  const idle = (async function* () { await closed; })();
  const q = sdk.query({ prompt: idle, options: { cwd: opt.cwd, pathToClaudeCodeExecutable: opt.exec } });
  try {
    const list = await q.supportedModels();
    const init = await q.initializationResult().catch(() => ({}));
    emit({ version: init.claude_code_version ?? '', models: list });
  } finally {
    end();
    for await (const _ of q) { /* drain until the cli exits */ }
  }
  return 0;
}

export async function main(argv, sdk, io) {
  const cmd = argv[0];
  const opt = parseArgs(argv.slice(1));
  const required = { run: ['cwd', 'exec'], 'run-profile': ['cwd', 'exec', 'mcp-servers'], messages: ['session', 'cwd'], list: ['cwd'], models: ['cwd', 'exec'] }[cmd];
  if (!required) { io.stderr.write(`unknown command '${cmd}'\n`); return 2; }
  const missing = required.filter(k => typeof opt[k] !== 'string');
  if (missing.length) { io.stderr.write(`missing --${missing.join(', --')}\n`); return 2; }
  if ((cmd === 'run' || cmd === 'run-profile') && !opt['session-id'] === !opt.resume) {
    io.stderr.write('exactly one of --session-id and --resume is required\n');
    return 2;
  }
  return { run, 'run-profile': run, messages, list, models }[cmd](opt, sdk, io);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sdk = await import('@anthropic-ai/claude-agent-sdk');
  const code = await main(process.argv.slice(2), sdk, process).catch(e => {
    process.stderr.write(`${e?.stack ?? e}\n`);
    return 1;
  });
  process.stdout.write('', () => process.exit(code));
}

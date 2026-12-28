// round-trips the shim's own protocol against a fake sdk; no claude process runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { main } from './shim.mjs';

function harness() {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const frames = [];
  const waiters = [];
  let buf = '';
  stdout.on('data', d => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const frame = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      frames.push(frame);
      for (const w of [...waiters]) if (w.match(frame)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(frame); }
    }
  });
  const next = match => {
    const found = frames.find(match);
    if (found) return Promise.resolve(found);
    return new Promise(resolve => waiters.push({ match, resolve }));
  };
  const send = obj => stdin.write(JSON.stringify(obj) + '\n');
  return { io: { stdin, stdout, stderr }, frames, next, send };
}

// fakeSdk runs one turn per prompt: each prompt asks for one tool permission and
// reports the decision as assistant text.
function fakeSdk(seen) {
  return {
    query({ prompt, options }) {
      seen.options = options;
      let interruptAbort = null;
      const gen = (async function* () {
        yield { type: 'system', subtype: 'init', session_id: options.sessionId ?? options.resume };
        for await (const user of prompt) {
          seen.prompts.push(user);
          const controller = new AbortController();
          interruptAbort = () => controller.abort();
          const tool = user.message.content === 'ask' ? 'AskUserQuestion' : 'Bash';
          const decision = await options.canUseTool(tool, { command: 'ls' }, {
            requestId: `req-${seen.prompts.length}`, toolUseID: `tool-${seen.prompts.length}`, signal: controller.signal,
          });
          yield { type: 'assistant', uuid: `a-${seen.prompts.length}`, message: { content: [{ type: 'text', text: JSON.stringify(decision) }] } };
          yield { type: 'result', subtype: 'success' };
        }
      })();
      gen.interrupt = async () => { interruptAbort?.(); return { still_queued: [] }; };
      gen.setModel = async model => {
        if (model === 'refuse') throw new Error('no such model');
        (seen.models ??= []).push(model);
      };
      gen.applyFlagSettings = async settings => { (seen.flags ??= []).push(settings); };
      gen.mcpServerStatus = async () => {
        if (seen.mcpFails) throw new Error('mcp gone');
        return [{ name: 'fixture', status: 'connected', tools: [{ name: 'echo', annotations: {} }] }];
      };
      gen.supportedModels = async () => [{ value: 'opus', displayName: 'Opus', supportedEffortLevels: ['low', 'high'] }];
      gen.initializationResult = async () => {
        if (seen.initFails) throw new Error('cli gone');
        return { claude_code_version: '2.1.318' };
      };
      // seen.context is what the summary adds to the model; contextFails
      // makes the ask fail, and contextHeld holds its answer until the test
      // calls seen.releaseContext.
      gen.getContextUsage = async opts => {
        seen.usage = opts;
        seen.contextAsks = (seen.contextAsks ?? 0) + 1;
        if (seen.contextFails) throw new Error('usage gone');
        if (seen.contextHeld) await new Promise(r => { seen.releaseContext = r; });
        return { model: 'claude-opus-5-5', ...seen.context };
      };
      gen.setPermissionMode = async mode => {
        if (mode === 'refuse') throw new Error('unsupported mode');
        seen.modes.push(mode);
      };
      return gen;
    },
  };
}

test('relays prompts, requests, answers, interrupts and exit', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [] };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-1', '--permission-mode', 'default'], fakeSdk(seen), h.io);

  assert.equal((await h.next(f => f.type === 'event')).msg.subtype, 'init');
  assert.equal(seen.options.permissionMode, 'default', 'the mode the service passed');
  assert.equal(seen.options.settingSources, undefined, 'default setting sources must not be narrowed');
  assert.equal(seen.options.sessionId, 's-1');

  h.send({ type: 'prompt', uuid: 'u-1', text: 'run it' });
  const request = await h.next(f => f.type === 'request');
  assert.deepEqual([request.id, request.kind, request.tool, request.toolUseId], ['req-1', 'permission', 'Bash', 'tool-1']);
  assert.equal(seen.prompts[0].uuid, 'u-1', 'the service-minted uuid reaches the sdk');

  h.send({ type: 'answer', id: 'req-1', decision: 'deny', message: 'not now' });
  assert.equal((await h.next(f => f.type === 'answer_accepted')).id, 'req-1');
  const reply = await h.next(f => f.type === 'event' && f.msg.uuid === 'a-1');
  assert.deepEqual(JSON.parse(reply.msg.message.content[0].text), { behavior: 'deny', message: 'not now', toolUseID: 'tool-1' });

  h.send({ type: 'answer', id: 'req-1', decision: 'allow' });
  assert.equal((await h.next(f => f.type === 'answer_rejected')).id, 'req-1', 'a second answer is reported, not delivered');

  h.send({ type: 'prompt', uuid: 'u-2', text: 'ask' });
  const question = await h.next(f => f.type === 'request' && f.id === 'req-2');
  assert.equal(question.kind, 'question');
  h.send({ type: 'answer', id: 'req-2', answers: { 'Which?': 'Blue' } });
  const answered = await h.next(f => f.type === 'event' && f.msg.uuid === 'a-2');
  assert.deepEqual(JSON.parse(answered.msg.message.content[0].text).updatedInput.answers, { 'Which?': 'Blue' });

  h.send({ type: 'prompt', uuid: 'u-3', text: 'run again' });
  await h.next(f => f.type === 'request' && f.id === 'req-3');
  h.send({ type: 'interrupt' });
  assert.equal((await h.next(f => f.type === 'request_resolved')).id, 'req-3');
  await h.next(f => f.type === 'interrupted');

  h.send({ type: 'close' });
  assert.equal(await done, 0);
  assert.equal(h.frames.at(-1).type, 'exit');
});

test('passes the chosen mode, omits it when none is given, and switches on request', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [] };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--resume', 's-2', '--permission-mode', 'auto'], fakeSdk(seen), h.io);
  await h.next(f => f.type === 'event');
  assert.equal(seen.options.permissionMode, 'auto');

  h.send({ type: 'set_permission_mode', id: 'm-1', mode: 'plan' });
  assert.deepEqual(await h.next(f => f.type === 'permission_mode_set' && f.id === 'm-1'), { type: 'permission_mode_set', id: 'm-1', mode: 'plan' });
  assert.deepEqual(seen.modes, ['plan']);
  h.send({ type: 'set_permission_mode', id: 'm-2', mode: 'refuse' });
  const refused = await h.next(f => f.type === 'permission_mode_set' && f.id === 'm-2');
  assert.equal(refused.error, 'unsupported mode', 'a failed switch is reported, not hidden');
  h.send({ type: 'close' });
  assert.equal(await done, 0);

  const h2 = harness();
  const seen2 = { prompts: [], modes: [] };
  const done2 = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-3'], fakeSdk(seen2), h2.io);
  await h2.next(f => f.type === 'event');
  assert.equal('permissionMode' in seen2.options, false, 'no mode passed: claude\'s own settings decide');
  h2.send({ type: 'close' });
  assert.equal(await done2, 0);
});

test('refuses to start without exactly one session flag', async () => {
  const h = harness();
  const code = await main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude'], fakeSdk({ prompts: [], modes: [] }), h.io);
  assert.equal(code, 2);
});

test('passes model and effort, switches both on request, and lists models idle', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [] };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-4', '--model', 'haiku', '--effort', 'low'], fakeSdk(seen), h.io);
  await h.next(f => f.type === 'event');
  assert.equal(seen.options.model, 'haiku');
  assert.equal(seen.options.effort, 'low');
  h.send({ type: 'set_model', id: 'x-1', model: 'sonnet' });
  assert.deepEqual(await h.next(f => f.type === 'model_set' && f.id === 'x-1'), { type: 'model_set', id: 'x-1', model: 'sonnet' });
  h.send({ type: 'set_effort', id: 'x-2', effort: 'high' });
  assert.deepEqual(await h.next(f => f.type === 'effort_set' && f.id === 'x-2'), { type: 'effort_set', id: 'x-2', effort: 'high' });
  assert.deepEqual(seen.models, ['sonnet']);
  assert.deepEqual(seen.flags, [{ effortLevel: 'high' }]);
  h.send({ type: 'set_model', id: 'x-3', model: 'refuse' });
  assert.equal((await h.next(f => f.type === 'model_set' && f.id === 'x-3')).error, 'no such model');
  h.send({ type: 'close' });
  assert.equal(await done, 0);

  const h2 = harness();
  const seen2 = { prompts: [], modes: [] };
  const done2 = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-5'], fakeSdk(seen2), h2.io);
  await h2.next(f => f.type === 'event');
  assert.equal('model' in seen2.options, false, 'no model chosen: the settings decide');
  assert.equal('effort' in seen2.options, false, 'no effort chosen: the settings decide');
  h2.send({ type: 'close' });
  assert.equal(await done2, 0);

  const h3 = harness();
  const seen3 = { prompts: [], modes: [] };
  assert.equal(await main(['models', '--cwd', '/tmp/x', '--exec', '/bin/claude'], fakeSdk(seen3), h3.io), 0);
  const listed = await h3.next(f => 'models' in f);
  assert.equal(listed.version, '2.1.318');
  assert.equal(listed.models[0].value, 'opus');
  assert.equal(seen3.prompts.length, 0, 'the models command sends no prompt');
});


test('run-profile is run with the servers it is given, and nothing else changed', async () => {
  const mcpServers = { 'baab_Studio-2': { type: 'stdio', command: '/opt/baab', args: ['--name', 'a b'] } };
  const optionsOf = async args => {
    const h = harness();
    const seen = { prompts: [], modes: [] };
    const done = main([...args, '--cwd', '/tmp/x', '--exec', '/bin/claude'], fakeSdk(seen), h.io);
    await h.next(f => f.type === 'event');
    h.send({ type: 'close' });
    assert.equal(await done, 0);
    const { canUseTool, stderr, ...rest } = seen.options;
    assert.equal(typeof canUseTool, 'function', 'requests still reach the operator');
    return rest;
  };
  for (const session of [['--session-id', 's-30'], ['--resume', 's-30']]) {
    const plain = await optionsOf(['run', ...session]);
    assert.equal('mcpServers' in plain, false);
    const profiled = await optionsOf(['run-profile', '--mcp-servers', JSON.stringify({ mcpServers }), ...session]);
    assert.deepEqual(profiled, { ...plain, mcpServers });
  }
  const h = harness();
  const sdk = fakeSdk({ prompts: [], modes: [] });
  const base = ['--cwd', '/tmp/x', '--exec', '/bin/claude'];
  assert.equal(await main(['run-profile', '--session-id', 's-31', ...base], sdk, h.io), 2, 'no servers given');
  assert.equal(await main(['run-profile', '--mcp-servers', '{}', ...base], sdk, h.io), 2, 'no session given');
});

test('an idle launch reports ready without a prompt, and takes one later', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [] };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--resume', 's-6', '--idle'], fakeSdk(seen), h.io);
  const ready = await h.next(f => f.type === 'ready');
  assert.deepEqual(ready, { type: 'ready', version: '2.1.318', model: 'claude-opus-5-5' });
  assert.deepEqual(seen.usage, { detail: 'summary' }, 'the model comes from the summary, which runs no turn');
  assert.equal(seen.prompts.length, 0, 'ready sends no prompt');
  assert.equal(seen.options.resume, 's-6');
  h.send({ type: 'prompt', uuid: 'u-1', text: 'go' });
  await h.next(f => f.type === 'request');
  assert.equal(seen.prompts.length, 1);
  h.send({ type: 'close' });
  h.send({ type: 'answer', id: 'req-1', decision: 'deny' });
  assert.equal(await done, 0);

  const h2 = harness();
  const seen2 = { prompts: [], modes: [] };
  const done2 = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-7'], fakeSdk(seen2), h2.io);
  await h2.next(f => f.type === 'event');
  h2.send({ type: 'close' });
  assert.equal(await done2, 0);
  assert.equal(h2.frames.some(f => f.type === 'ready'), false, 'a launch with a prompt coming reports no ready');
});

// made-up figures, with a category the bridge does not pass on.
const summary = { totalTokens: 41000, maxTokens: 200000, percentage: 21, autoCompactThreshold: 167000, isAutoCompactEnabled: true, categories: [{ name: 'Messages', tokens: 30000 }] };
const contextFrame = { type: 'context', totalTokens: 41000, maxTokens: 200000, percentage: 21, autoCompactThreshold: 167000, isAutoCompactEnabled: true };

test('passes on the context use at an idle start and after each turn\'s result', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [], context: summary };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--resume', 's-20', '--idle'], fakeSdk(seen), h.io);
  await h.next(f => f.type === 'ready');
  assert.deepEqual(await h.next(f => f.type === 'context'), contextFrame, 'the idle start\'s summary, without its categories');
  assert.equal(seen.contextAsks, 1, 'one ask at the idle start, for the model and the context');

  h.send({ type: 'prompt', uuid: 'u-1', text: 'go' });
  await h.next(f => f.type === 'request');
  h.send({ type: 'answer', id: 'req-1', decision: 'deny' });
  await h.next(f => f.type === 'event' && f.msg.type === 'result');
  await new Promise(r => setTimeout(r, 20));
  const result = h.frames.findIndex(f => f.type === 'event' && f.msg.type === 'result');
  const after = h.frames.findIndex((f, i) => i > result && f.type === 'context');
  assert.ok(after > result, 'the turn\'s result is relayed first, then the context');
  assert.deepEqual(h.frames[after], contextFrame);
  assert.deepEqual(seen.usage, { detail: 'summary' }, 'the summary, which runs no turn');
  assert.equal(seen.contextAsks, 2);
  h.send({ type: 'close' });
  assert.equal(await done, 0);
});

test('a context ask that fails, or is answered after the exit, passes on nothing', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [], context: summary, contextFails: true };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-21'], fakeSdk(seen), h.io);
  h.send({ type: 'prompt', uuid: 'u-1', text: 'go' });
  await h.next(f => f.type === 'request');
  h.send({ type: 'answer', id: 'req-1', decision: 'deny' });
  await h.next(f => f.type === 'event' && f.msg.type === 'result');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(seen.contextAsks, 1);
  h.send({ type: 'close' });
  assert.equal(await done, 0);
  assert.equal(h.frames.some(f => f.type === 'context' || f.type === 'error'), false, 'a failed ask is dropped, and is no error');

  const h2 = harness();
  const seen2 = { prompts: [], modes: [], context: summary, contextHeld: true };
  const done2 = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-22'], fakeSdk(seen2), h2.io);
  h2.send({ type: 'prompt', uuid: 'u-1', text: 'go' });
  await h2.next(f => f.type === 'request');
  h2.send({ type: 'answer', id: 'req-1', decision: 'deny' });
  await h2.next(f => f.type === 'event' && f.msg.type === 'result');
  h2.send({ type: 'close' });
  assert.equal(await done2, 0, 'the exit does not wait on the ask');
  seen2.releaseContext();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(h2.frames.at(-1).type, 'exit', 'nothing is relayed after the exit');
  assert.equal(h2.frames.some(f => f.type === 'context'), false);
});

test('an idle launch whose initialize fails reports an error and no ready', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [], initFails: true };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--resume', 's-8', '--idle'], fakeSdk(seen), h.io);
  const error = await h.next(f => f.type === 'error');
  assert.match(error.message, /did not answer initialize: cli gone/);
  assert.equal(h.frames.some(f => f.type === 'ready'), false);
  h.send({ type: 'close' });
  assert.equal(await done, 0);
});

test('relays mcpServerStatus() verbatim, and its failure', async () => {
  const h = harness();
  const seen = { prompts: [], modes: [] };
  const done = main(['run', '--cwd', '/tmp/x', '--exec', '/bin/claude', '--session-id', 's-9'], fakeSdk(seen), h.io);
  await h.next(f => f.type === 'event');
  h.send({ type: 'mcp_status', id: 'mcp-1' });
  assert.deepEqual(await h.next(f => f.type === 'mcp_status' && f.id === 'mcp-1'), {
    type: 'mcp_status', id: 'mcp-1', servers: [{ name: 'fixture', status: 'connected', tools: [{ name: 'echo', annotations: {} }] }],
  });
  seen.mcpFails = true;
  h.send({ type: 'mcp_status', id: 'mcp-2' });
  assert.deepEqual(await h.next(f => f.type === 'mcp_status' && f.id === 'mcp-2'), { type: 'mcp_status', id: 'mcp-2', error: 'mcp gone' });
  h.send({ type: 'close' });
  assert.equal(await done, 0);
});

// messages passes on the transcript's isApiErrorMessage and error for each
// message written by no model, which the sdk's reader drops, so the adapter
// can tell claude's bookkeeping from an api error; one the transcript does
// not hold gets nothing, and the rest are as the reader gives them.
test('messages reads the api-error flags of synthetic messages from the transcript', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const config = mkdtempSync(join(tmpdir(), 'shim-transcript-'));
  try {
    const session = '11111111-2222-4333-8444-555555555555';
    const synthetic = (uuid, text) => ({ type: 'assistant', uuid, session_id: session, message: { model: '<synthetic>', role: 'assistant', content: [{ type: 'text', text }] }, parent_tool_use_id: null });
    const reader = [
      { type: 'user', uuid: 'u1', session_id: session, message: { role: 'user', content: 'hello' }, parent_tool_use_id: null },
      synthetic('s-book', 'No response requested.'),
      synthetic('s-err', 'Login reached its time limit'),
      synthetic('s-gone', 'not in the transcript'),
      synthetic('s-bare', 'in the transcript with no flag'),
      synthetic('s-null', 'in the transcript with a null flag'),
      synthetic('s-other', 'flagged in the transcript by another session'),
    ];
    const transcript = [
      { type: 'user', uuid: 'u1', sessionId: session, message: { role: 'user', content: 'hello' } },
      { type: 'assistant', uuid: 's-book', sessionId: session, isApiErrorMessage: false, message: { model: '<synthetic>', content: [] } },
      { type: 'assistant', uuid: 's-err', sessionId: session, isApiErrorMessage: true, error: 'authentication_failed', message: { model: '<synthetic>', content: [] } },
      { type: 'assistant', uuid: 's-bare', sessionId: session, message: { model: '<synthetic>', content: [] } },
      { type: 'assistant', uuid: 's-null', sessionId: session, isApiErrorMessage: null, message: { model: '<synthetic>', content: [] } },
      // an entry of another session in the file: the file is found by its
      // name, which is no proof of what it holds.
      { type: 'assistant', uuid: 's-other', sessionId: '99999999-2222-4333-8444-555555555555', isApiErrorMessage: true, error: 'from elsewhere', message: { model: '<synthetic>', content: [] } },
    ].map(e => JSON.stringify(e)).join('\n') + '\n';
    const sdk = { getSessionMessages: async () => reader };
    for (const folder of ['-work-checkout', 'another-folder']) {
      rmSync(join(config, 'projects'), { recursive: true, force: true });
      mkdirSync(join(config, 'projects', folder), { recursive: true });
      writeFileSync(join(config, 'projects', folder, `${session}.jsonl`), transcript);
      const h = harness();
      h.io.env = { CLAUDE_CONFIG_DIR: config };
      assert.equal(await main(['messages', '--session', session, '--cwd', '/work/checkout'], sdk, h.io), 0);
      await new Promise(r => setImmediate(r));
      const byId = Object.fromEntries(h.frames.map(f => [f.uuid, f]));
      assert.equal(byId['s-book'].isApiErrorMessage, false, folder);
      assert.equal(byId['s-book'].error, undefined, folder);
      assert.equal(byId['s-err'].isApiErrorMessage, true, folder);
      assert.equal(byId['s-err'].error, 'authentication_failed', folder);
      assert.equal('isApiErrorMessage' in byId['s-gone'], false, folder);
      // a transcript entry with no flag, or one that is not a boolean, is
      // passed on with none, never as false.
      assert.equal('isApiErrorMessage' in byId['s-bare'], false, folder);
      assert.equal('isApiErrorMessage' in byId['s-null'], false, folder);
      assert.equal('isApiErrorMessage' in byId.u1, false, folder);
      assert.equal('isApiErrorMessage' in byId['s-other'], false, `${folder}: another session's entry gave its flags`);
    }
    // with no transcript at all, nothing is added.
    rmSync(join(config, 'projects'), { recursive: true, force: true });
    const h = harness();
    h.io.env = { CLAUDE_CONFIG_DIR: config };
    await main(['messages', '--session', session, '--cwd', '/work/checkout'], sdk, h.io);
    await new Promise(r => setImmediate(r));
    assert.equal(h.frames.some(f => 'isApiErrorMessage' in f), false);
  } finally {
    rmSync(config, { recursive: true, force: true });
  }
});

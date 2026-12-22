package claude

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"maps"
	"math"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
)

// shimFrame is one line from the shim. the shim's protocol is documented in
// shim/claude/shim.mjs.
type shimFrame struct {
	Type           string
	ID             string
	Kind           string
	Outcome        string
	Message        string
	Code           int
	Msg            map[string]any `dd:",+opaque,+nullable"`
	Tool           string
	Input          any    `dd:",+opaque,+nullable"`
	ToolUseID      string `dd:"toolUseId"`
	Title          string `dd:",+nullable"`
	DisplayName    string `dd:"displayName,+nullable"`
	Description    string `dd:",+nullable"`
	DecisionReason string `dd:"decisionReason,+nullable"`
	BlockedPath    string `dd:"blockedPath,+nullable"`
	Suggestions    any    `dd:",+opaque,+nullable"`
	Mode           string `dd:",+nullable"`
	Error          string `dd:",+nullable"`
	Version        string `dd:",+nullable"`
	Model          string `dd:",+nullable"`
	Servers        any    `dd:",+opaque,+nullable"`
	// the context frame: getContextUsage's summary, as the shim passes it on.
	TotalTokens          int64   `dd:"totalTokens,+nullable"`
	MaxTokens            int64   `dd:"maxTokens,+nullable"`
	Percentage           float64 `dd:"percentage,+nullable"`
	AutoCompactThreshold int64   `dd:"autoCompactThreshold,+nullable"`
	IsAutoCompactEnabled bool    `dd:"isAutoCompactEnabled,+nullable"`
}

// command frames sent to the shim.
type promptFrame struct {
	Type string
	UUID string
	Text string
}

type answerFrame struct {
	Type     string
	ID       string
	Decision string            `dd:",+omitempty"`
	Message  string            `dd:",+omitempty"`
	Answers  map[string]string `dd:",+omitempty"`
}

type controlFrame struct {
	Type string
}

// modeSwitch is a mode switch waiting for the shim's reply. only the reply
// handler removes it: it applies a confirmed mode and reports it as a mode
// change before waking the waiter, so every mode fact reaches the sink in the
// order claude reported it, and whatever the reader handles next already sees
// it. done is buffered, so a waiter that gave up never blocks the reader.
type modeSwitch struct {
	kind string // "" for a permission mode, else "model" or "effort"
	mode string
	done chan error
}

type settingFrame struct {
	Type   string
	ID     string
	Model  string `dd:",+omitempty"`
	Effort string `dd:",+omitempty"`
}

type modeFrame struct {
	Type string
	ID   string
	Mode string
}

// mcpFrame asks the shim for mcpServerStatus().
type mcpFrame struct {
	Type string
	ID   string
}

// claude announces no change to its MCP servers on the stream, and reports
// one that is still connecting as pending (capability report, 2026-11-12). so
// the adapter asks as the runtime starts, again every mcpSettle while any
// server is connecting (up to mcpSettleTries in a row), and again whenever a
// turn's system/init reports other statuses than the last answer did.
var mcpSettle = time.Second

const mcpSettleTries = 60

// modeTimeout bounds the wait for the shim to confirm a mode switch, which the
// sdk answers at once (capability report, 2.1.318).
var modeTimeout = 30 * time.Second

// runtime is one shim process bound to one claude session.
type runtime struct {
	nativeID string
	cmd      *exec.Cmd
	stdin    io.WriteCloser
	sink     harness.Sink
	// stopping latches a fenced stop: no answer that would let work go on
	// is delivered after it (harness.CarriesWork).
	stopping bool

	mu       sync.Mutex
	requests map[string]string      // service request id -> sdk requestId
	byNative map[string]string      // sdk requestId -> service request id
	answers  map[string]chan error  // sdk requestId -> the answer waiting for the shim's verdict
	modes    map[string]*modeSwitch // mode switch id -> the switch waiting for the shim's reply
	nextMode int
	// launchMode is the permission mode the launch passed.
	launchMode string
	reqModel   string // the model last passed or confirmed; empty if none was chosen
	reqEffort  string // the effort last passed or confirmed; empty if none was chosen
	liveModel  string // the model as system/init last reported it
	// backgroundSeen is when each background task still running was first
	// seen, by task id.
	backgroundSeen map[string]time.Time
	mode           string // the permission mode as last reported or confirmed
	started        bool   // the first init, or an idle launch's ready, has been reported
	// wrongSession latches a frame naming another session than nativeID:
	// it is reported once, and nothing more is relayed.
	wrongSession bool
	interrupted  bool   // an interrupt was sent during the current turn
	gone         bool   // the shim's output has ended
	failure      string // the shim's last error frame
	// the MCP servers: an ask in flight, another wanted after it, the asks
	// so far, the statuses claude gave in its last answer (its own words, by
	// name), and how many asks in a row found a server still connecting.
	mcpAsking   bool
	mcpAgain    bool
	mcpNext     int
	mcpStatuses map[string]string
	mcpSettles  int
}

// errExited fails an answer whose runtime ended before the shim confirmed it.
var errExited = errors.New("the claude runtime exited before the answer was confirmed")

// start runs the shim.
func start(cmd *exec.Cmd, nativeID string, sink harness.Sink, launchMode string, idle bool) (*runtime, error) {
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("starting claude shim: %w", err)
	}
	r := &runtime{
		nativeID:   nativeID,
		cmd:        cmd,
		stdin:      stdin,
		sink:       sink,
		requests:   make(map[string]string),
		byNative:   make(map[string]string),
		answers:    make(map[string]chan error),
		modes:      make(map[string]*modeSwitch),
		launchMode: launchMode,
	}
	go logStderr(nativeID, stderr)
	go r.read(stdout)
	if idle {
		time.AfterFunc(idleReadyTimeout, r.readyOverdue)
	}
	return r, nil
}

// idleReadyTimeout bounds how long a start with no prompt waits for claude to
// answer: past it, the runtime is stopped, so the conversation is left with
// no runtime and can be started again rather than starting for ever. the
// shim's own wait on initialize is 30 seconds, inside this one.
var idleReadyTimeout = time.Minute

// readyOverdue stops an idle launch that has not reported started in time:
// the reason is kept for the exit, and the shim's process group (the shim,
// claude, and anything claude started) is killed, since claude never answered
// and nothing of the session was written. its exit is reported as for any
// runtime, and the service records the error.
func (r *runtime) readyOverdue() {
	r.mu.Lock()
	if r.started || r.gone || r.cmd == nil || r.cmd.Process == nil {
		r.mu.Unlock()
		return
	}
	reason := fmt.Sprintf("claude did not answer within %s of a start with no prompt, so the runtime was stopped", idleReadyTimeout)
	if r.failure != "" {
		reason = r.failure + "; " + reason
	}
	r.failure = reason
	pid := r.cmd.Process.Pid
	r.mu.Unlock()
	dl.Warnf("claude shim for '%s': %s", r.nativeID, reason)
	if err := syscall.Kill(-pid, syscall.SIGKILL); err != nil {
		dl.Warnf("stopping claude shim for '%s': %v", r.nativeID, err)
	}
}

func (r *runtime) NativeID() string {
	return r.nativeID
}

func (r *runtime) Prompt(uuid, text string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.wrongSession {
		return fmt.Errorf("%w: %w", harness.ErrPromptRefused, harness.ErrWrongSession)
	}
	r.interrupted = false
	return r.send(&promptFrame{Type: "prompt", UUID: uuid, Text: text})
}

// Answer returns once the shim says whether the request was still waiting. a
// request the sdk aborted in the meantime is rejected by the shim, and reports
// ErrNotPending rather than success. once fenced, an answer that would let
// work go on is not sent, and reports ErrStopping: the request still waits,
// for a denial or for the interrupt that follows.
func (r *runtime) Answer(requestID string, answer harness.Answer) error {
	r.mu.Lock()
	native, ok := r.requests[requestID]
	if !ok {
		r.mu.Unlock()
		return harness.ErrNotPending
	}
	if r.stopping && harness.CarriesWork(answer) {
		r.mu.Unlock()
		return harness.ErrStopping
	}
	if r.gone {
		r.mu.Unlock()
		return errExited
	}
	delete(r.requests, requestID)
	delete(r.byNative, native)
	verdict := make(chan error, 1)
	r.answers[native] = verdict
	if err := r.send(&answerFrame{Type: "answer", ID: native, Decision: answer.Decision, Message: answer.Message, Answers: answer.Answers}); err != nil {
		delete(r.answers, native)
		r.mu.Unlock()
		return err
	}
	r.mu.Unlock()
	return <-verdict
}

// verdict settles an answer waiting on the shim.
func (r *runtime) verdict(native string, err error) {
	r.mu.Lock()
	waiting, ok := r.answers[native]
	delete(r.answers, native)
	r.mu.Unlock()
	if ok {
		waiting <- err
	} else {
		dl.Warnf("claude shim for '%s' confirmed an answer nobody was waiting for", r.nativeID)
	}
}

func (r *runtime) Interrupt() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.interrupted = true
	return r.send(&controlFrame{Type: "interrupt"})
}

// modeChanged is the event for a permission mode claude confirmed or reported.
func modeChanged(mode, text string) *model.Event {
	return &model.Event{
		Kind:   model.EventRuntime,
		Status: model.StatusModeChanged,
		Origin: model.OriginManaged,
		Text:   text,
		Facts:  &model.RuntimeFacts{PermissionMode: mode},
	}
}

// SetPermissionMode asks the shim to switch the session's mode and returns once
// the sdk has confirmed or refused it. the switch applies from the next tool
// call; a request already pending stays pending.
func (r *runtime) SetPermissionMode(mode string) error {
	r.mu.Lock()
	if r.gone {
		r.mu.Unlock()
		return errExited
	}
	r.nextMode++
	id := fmt.Sprintf("mode-%d", r.nextMode)
	done := make(chan error, 1)
	r.modes[id] = &modeSwitch{mode: mode, done: done}
	if err := r.send(&modeFrame{Type: "set_permission_mode", ID: id, Mode: mode}); err != nil {
		delete(r.modes, id)
		r.mu.Unlock()
		return err
	}
	r.mu.Unlock()
	// the switch stays registered until its reply is read, even after the
	// timeout, so a late confirmation is still applied and reported.
	select {
	case err := <-done:
		return err
	case <-time.After(modeTimeout):
		return fmt.Errorf("%w: claude did not confirm the switch to '%s' within %s", harness.ErrModeUnconfirmed, mode, modeTimeout)
	}
}

// SetModel asks claude for the model and effort the operator chose, sending
// only what differs from what was last passed or confirmed, and returns once
// claude has confirmed each. the change applies from the next response. the
// live model is not written here: the next system/init reports it. claude
// never reports effort, so a confirmed effort is only what was requested.
func (r *runtime) SetModel(model, effort string) (bool, error) {
	r.mu.Lock()
	current, currentEffort := r.reqModel, r.reqEffort
	r.mu.Unlock()
	modelSent := model != "" && model != current
	if modelSent {
		if err := r.setSetting("model", model); err != nil {
			return false, err
		}
	}
	if effort != "" && effort != currentEffort {
		if err := r.setSetting("effort", effort); err != nil {
			if modelSent && !errors.Is(err, harness.ErrSettingUnconfirmed) {
				return false, fmt.Errorf("%w: %w", harness.ErrEffortRefused, err)
			}
			return false, err
		}
	}
	return false, nil
}

// Stopping fences a stop: from now on no answer that would let work go on
// reaches the shim, even one accepted before the stop, so no tool runs once
// it returns; the interrupt that follows aborts the request.
func (r *runtime) Stopping() {
	r.mu.Lock()
	r.stopping = true
	r.mu.Unlock()
}

// setSetting sends set_model or set_effort and waits for the shim's reply.
func (r *runtime) setSetting(kind, value string) error {
	r.mu.Lock()
	if r.gone {
		r.mu.Unlock()
		return errExited
	}
	r.nextMode++
	id := fmt.Sprintf("%s-%d", kind, r.nextMode)
	done := make(chan error, 1)
	r.modes[id] = &modeSwitch{kind: kind, mode: value, done: done}
	frame := &settingFrame{Type: "set_" + kind, ID: id}
	if kind == "model" {
		frame.Model = value
	} else {
		frame.Effort = value
	}
	if err := r.send(frame); err != nil {
		delete(r.modes, id)
		r.mu.Unlock()
		return err
	}
	r.mu.Unlock()
	select {
	case err := <-done:
		return err
	case <-time.After(modeTimeout):
		return fmt.Errorf("%w: claude did not confirm %s '%s' within %s", harness.ErrSettingUnconfirmed, kind, value, modeTimeout)
	}
}

func (r *runtime) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.send(&controlFrame{Type: "close"})
}

// send writes one frame. callers hold r.mu.
func (r *runtime) send(frame any) error {
	line, err := dd.UnbindJSONL(frame)
	if err != nil {
		return err
	}
	if _, err := r.stdin.Write(line); err != nil {
		return fmt.Errorf("writing to claude shim: %w", err)
	}
	return nil
}

// read drains the shim's stdout until it exits, then reports the exit.
func (r *runtime) read(stdout io.Reader) {
	reader := bufio.NewReader(stdout)
	for {
		line, err := reader.ReadBytes('\n')
		if len(strings.TrimSpace(string(line))) > 0 {
			r.handle(line)
		}
		if err != nil {
			if !errors.Is(err, io.EOF) {
				dl.Warnf("reading claude shim for '%s': %v", r.nativeID, err)
			}
			break
		}
	}
	r.mu.Lock()
	r.gone = true
	for native, waiting := range r.answers {
		waiting <- errExited
		delete(r.answers, native)
	}
	for id, waiting := range r.modes {
		waiting.done <- errExited
		delete(r.modes, id)
	}
	r.mu.Unlock()
	err := r.cmd.Wait()
	r.mu.Lock()
	if err == nil && r.failure != "" {
		err = errors.New(r.failure)
	} else if err != nil && r.failure != "" {
		err = fmt.Errorf("%w: %s", err, r.failure)
	}
	r.mu.Unlock()
	// the shim runs in a process group of its own, which claude code and
	// what it starts join: the exit names any still running, or says it could
	// not check, never a clean stop it did not see.
	if left := harness.Leftovers(harness.GroupSurvivors(r.cmd.Process.Pid, survivorGrace)); left != nil {
		err = errors.Join(err, left)
	}
	r.sink.Exited(err)
}

func (r *runtime) handle(line []byte) {
	frame := &shimFrame{}
	if err := dd.BindJSON(frame, line); err != nil {
		dl.Warnf("unreadable frame from claude shim for '%s': %v", r.nativeID, err)
		return
	}
	switch frame.Type {
	case "event":
		r.event(frame.Msg)
	case "request":
		r.request(frame)
	case "request_resolved":
		r.mu.Lock()
		id, ok := r.byNative[frame.ID]
		delete(r.byNative, frame.ID)
		delete(r.requests, id)
		r.mu.Unlock()
		// reported after the unlock: an answer that lands in the gap finds
		// nothing and gets ErrNotPending, and the service records it aborted.
		// that is safe only because the shim's outcome here is always
		// aborted, so the record is the same either way, and made once.
		if ok {
			r.sink.Resolved(id, frame.Outcome)
		}
	case "answer_accepted":
		r.verdict(frame.ID, nil)
	case "answer_rejected":
		r.verdict(frame.ID, harness.ErrNotPending)
	case "error":
		dl.Warnf("claude shim for '%s': %s", r.nativeID, frame.Message)
		r.mu.Lock()
		r.failure = frame.Message
		r.mu.Unlock()
	case "model_set", "effort_set":
		r.mu.Lock()
		waiting, ok := r.modes[frame.ID]
		delete(r.modes, frame.ID)
		if ok && frame.Error == "" {
			if waiting.kind == "model" {
				r.reqModel = waiting.mode
			} else {
				r.reqEffort = waiting.mode
			}
		}
		r.mu.Unlock()
		if !ok {
			dl.Warnf("claude shim for '%s' confirmed a '%s' change it was never asked for", r.nativeID, frame.Type)
			return
		}
		if frame.Error != "" {
			waiting.done <- fmt.Errorf("claude refused %s '%s': %s", waiting.kind, waiting.mode, frame.Error)
			return
		}
		waiting.done <- nil
	case "permission_mode_set":
		r.mu.Lock()
		waiting, ok := r.modes[frame.ID]
		delete(r.modes, frame.ID)
		changed := false
		if ok && frame.Error == "" {
			changed = r.mode != waiting.mode
			r.mode = waiting.mode
		}
		r.mu.Unlock()
		if !ok {
			dl.Warnf("claude shim for '%s' confirmed a mode switch it was never asked for", r.nativeID)
			return
		}
		if frame.Error != "" {
			waiting.done <- fmt.Errorf("claude refused permission mode '%s': %s", waiting.mode, frame.Error)
			return
		}
		// reported before the waiter wakes, whether or not it is still
		// waiting, so the mode reaches the sink in claude's order.
		if changed {
			r.sink.Event(modeChanged(waiting.mode, "confirmed by claude; applies from the next tool call"))
		}
		waiting.done <- nil
	case "ready":
		r.ready(frame)
		r.askMCP()
	case "mcp_status":
		r.mcpAnswered(frame)
	case "context":
		r.context(frame)
	case "interrupted", "exit":
	default:
		dl.Debugf("unknown frame '%s' from claude shim for '%s'", frame.Type, r.nativeID)
	}
}

// ready is an idle launch's report that the session is up: claude's version
// and model, answered without a turn. it shows the runtime started in the
// mode the launch passed; claude reports its mode only at a turn's start, and
// a first turn that reports another records it as a change. a first init
// that came sooner has already reported the start.
func (r *runtime) ready(frame *shimFrame) {
	r.mu.Lock()
	if r.started {
		r.mu.Unlock()
		return
	}
	r.started = true
	r.mode = r.launchMode
	if frame.Model != "" {
		r.liveModel = frame.Model
	}
	// no session: claude has reported none yet. the first message that
	// carries one is checked against the session resumed.
	facts := &model.RuntimeFacts{
		Model:          frame.Model,
		Version:        frame.Version,
		PermissionMode: r.launchMode,
	}
	r.mu.Unlock()
	r.sink.Event(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Origin: model.OriginManaged, Text: "started with no prompt", Facts: facts})
}

// context passes on how much of the window the session holds, as claude
// answered getContextUsage at an idle start or a turn's end: its own
// percentage of the whole window, and where it says it will compact.
func (r *runtime) context(frame *shimFrame) {
	r.sink.Context(model.ContextUse{
		Tokens:      frame.TotalTokens,
		Window:      frame.MaxTokens,
		Percent:     int(math.Round(frame.Percentage)),
		CompactAt:   frame.AutoCompactThreshold,
		AutoCompact: frame.IsAutoCompactEnabled,
	})
}

// sameSession checks a session claude reports, in any frame that names one,
// against the session the runtime is bound to: the one resumed, or the one
// mega minted for a new session. the first that differs is reported as the
// session the runtime started on, so the service's guard records the error
// and stops it; from then on nothing more is relayed. it reports whether the
// frame may be relayed.
func (r *runtime) sameSession(reported string) bool {
	r.mu.Lock()
	if !r.wrongSession && reported == r.nativeID {
		r.mu.Unlock()
		return true
	}
	first := !r.wrongSession && reported != r.nativeID
	r.wrongSession = true
	r.mu.Unlock()
	if first {
		r.sink.Event(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Origin: model.OriginManaged, Text: "claude reported another session", Facts: &model.RuntimeFacts{Session: reported}})
	}
	return false
}

func (r *runtime) event(raw map[string]any) {
	if raw == nil {
		return
	}
	msg, err := bindMessage(raw)
	if err != nil {
		// a message the adapter cannot read is kept, whole, as a native
		// event, under the same session check as any other; the warning
		// still says what could not be read.
		dl.Warnf("claude shim for '%s': %v", r.nativeID, err)
		msg = &sdkMessage{}
		msg.Type, _ = raw["type"].(string)
		msg.Subtype, _ = raw["subtype"].(string)
		msg.UUID, _ = raw["uuid"].(string)
		msg.SessionID, _ = raw["session_id"].(string)
	}
	r.mu.Lock()
	wrong := r.wrongSession
	r.mu.Unlock()
	if wrong || (msg.SessionID != "" && !r.sameSession(msg.SessionID)) {
		return
	}
	if err != nil {
		r.recordUnreadable(msg, raw)
		return
	}
	if msg.Type == "system" && msg.Subtype == "background_tasks_changed" {
		// the whole current list of background work; the native event is
		// still recorded below, as before.
		r.backgroundChanged(raw)
	}
	if msg.Type == "rate_limit_event" {
		// the plan's limits, sent when they change; the native event is
		// still recorded below, as before.
		if windows := limitWindows(raw); len(windows) > 0 {
			r.sink.Limits(windows)
		}
	}
	if msg.Type == "stream_event" {
		if text := delta(msg); text != "" {
			r.sink.Delta(text)
		}
		return
	}
	if msg.Type == "system" && msg.Subtype == "init" {
		// a turn's init lists every MCP server with its status: the first
		// asks for the servers in full, and so does one whose statuses
		// differ from the last answer.
		statuses := initMCPStatuses(raw)
		r.mu.Lock()
		askMCP := !r.started || !maps.Equal(statuses, r.mcpStatuses)
		r.mu.Unlock()
		if askMCP {
			r.askMCP()
		}
		r.mu.Lock()
		first := !r.started
		r.started = true
		previous := r.mode
		if msg.PermissionMode != "" {
			r.mode = msg.PermissionMode
		}
		previousModel := r.liveModel
		if msg.Model != "" {
			r.liveModel = msg.Model
		}
		r.mu.Unlock()
		if !first && msg.Model != "" && msg.Model != previousModel {
			// the model as claude reports it at this turn's start, after a
			// switch or any change of its own: the one writer of the live model.
			r.sink.Event(&model.Event{Kind: model.EventRuntime, Status: model.StatusModelChanged, Origin: model.OriginManaged, Text: "reported by claude", Facts: &model.RuntimeFacts{Model: msg.Model}})
		}
		if !first && msg.PermissionMode != "" && msg.PermissionMode != previous {
			// claude re-reports init at the start of every turn. a mode that
			// differs from the last one known changed inside the session, as
			// when plan mode is left, or, at the first turn after an idle
			// launch, is not the one the launch passed.
			r.sink.Event(modeChanged(msg.PermissionMode, "reported by claude"))
		}
		if first {
			r.sink.Event(&model.Event{
				Kind:   model.EventRuntime,
				Status: model.StatusStarted,
				Origin: model.OriginManaged,
				Facts: &model.RuntimeFacts{
					Session:        msg.SessionID,
					Model:          msg.Model,
					Version:        msg.ClaudeCodeVersion,
					PermissionMode: msg.PermissionMode,
					Cwd:            msg.Cwd,
				},
				Raw: raw,
			})
		}
		// claude sends init at the start of every turn, one it begins by
		// itself included, and at no other time: the turn has started.
		r.sink.TurnStarted()
		if first {
			return
		}
	}
	evs, err := mapMessage(raw)
	if err != nil {
		dl.Warnf("claude shim for '%s': %v", r.nativeID, err)
		r.recordUnreadable(msg, raw)
		return
	}
	for _, ev := range evs {
		ev.Origin = model.OriginManaged
		if ev.Kind == model.EventTurnEnd {
			r.mu.Lock()
			if r.interrupted {
				// what an interrupted turn's result lists are claude's own
				// diagnostics, never a reason it failed: it keeps its subtype.
				ev.Status, ev.Text = model.TurnInterrupted, msg.Subtype
			}
			r.interrupted = false
			r.mu.Unlock()
		}
		r.sink.Event(ev)
	}
}

// recordUnreadable records a message the adapter could not read as a native event,
// with the whole message in Raw.
func (r *runtime) recordUnreadable(msg *sdkMessage, raw map[string]any) {
	ev := nativeEvent(msg, raw)
	ev.Origin = model.OriginManaged
	r.sink.Event(ev)
}

// request asks the service for an id while holding r.mu, so an answer cannot
// arrive before the mapping to the sdk's requestId exists.
func (r *runtime) request(frame *shimFrame) {
	// after a frame named another session, nothing more is passed on.
	r.mu.Lock()
	wrong := r.wrongSession
	r.mu.Unlock()
	if wrong {
		return
	}
	payload := map[string]any{"tool": frame.Tool}
	if frame.Kind == model.RequestQuestion {
		if input, ok := frame.Input.(map[string]any); ok {
			payload["questions"] = questions(input["questions"])
		}
	} else {
		payload["input"] = frame.Input
		for key, value := range map[string]string{
			"title": frame.Title, "display_name": frame.DisplayName, "description": frame.Description,
			"decision_reason": frame.DecisionReason, "blocked_path": frame.BlockedPath,
		} {
			if value != "" {
				payload[key] = value
			}
		}
	}
	kind := model.RequestPermission
	if frame.Kind == model.RequestQuestion {
		kind = model.RequestQuestion
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	// the mode the request was raised in: in auto mode, a request is one the
	// classifier and the checkout's rules did not settle on their own.
	if r.mode != "" {
		payload["permission_mode"] = r.mode
	}
	id := r.sink.Request(kind, payload)
	r.requests[id] = frame.ID
	r.byNative[frame.ID] = id
}

// questions builds mega's question shape, the same plain shape the codex and
// pi adapters build, from the sdk's AskUserQuestion questions: each question's
// text, header, multiSelect and options, each option's label and description,
// under the names the page reads. a field the sdk leaves out is left out, and
// nothing else it sends is passed on. a questions that is not a list gives
// none, recorded as null as before.
func questions(raw any) any {
	list, ok := raw.([]any)
	if !ok {
		return nil
	}
	shaped := []any{}
	for _, item := range list {
		q, ok := item.(map[string]any)
		if !ok {
			continue
		}
		question := pick(q, "question", "header", "multiSelect")
		if options, ok := q["options"].([]any); ok {
			picked := []any{}
			for _, item := range options {
				if option, ok := item.(map[string]any); ok {
					picked = append(picked, pick(option, "label", "description"))
				}
			}
			question["options"] = picked
		}
		shaped = append(shaped, question)
	}
	return shaped
}

// pick copies the named fields that are present in from.
func pick(from map[string]any, names ...string) map[string]any {
	to := make(map[string]any)
	for _, name := range names {
		if value, ok := from[name]; ok {
			to[name] = value
		}
	}
	return to
}

func logStderr(nativeID string, stderr io.Reader) {
	scanner := bufio.NewScanner(stderr)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	for scanner.Scan() {
		if line := strings.TrimSpace(scanner.Text()); line != "" {
			dl.Debugf("claude '%s': %s", nativeID, line)
		}
	}
}

// limitWindows reads a rate_limit_event's windows. on 2.1.331 they are in
// rate_limit_info.unifiedWindows, which the sdk's types do not declare, each
// by its name with a utilization as a fraction of 1, a reset in epoch
// seconds and a status (capability report, 2026-11-30): each is passed on
// in words (claudeWindow), with its figure as a percentage. where there are
// none, the limit the event names (rateLimitType) is passed on with its
// status and reset and no figure, as the declared fields give no figure on a
// scale the types state. the window's own name stays its id.
func limitWindows(raw map[string]any) []model.LimitWindow {
	info, _ := raw["rate_limit_info"].(map[string]any)
	if info == nil {
		return nil
	}
	resets := func(v any) time.Time {
		if secs, ok := v.(float64); ok && secs > 0 {
			return time.Unix(int64(secs), 0).UTC()
		}
		return time.Time{}
	}
	window := func(name string, status any, reset any) model.LimitWindow {
		label, minutes := claudeWindow(name)
		word, _ := status.(string)
		return model.LimitWindow{ID: name, Name: label, Minutes: minutes, ResetsAt: resets(reset), Status: claudeStatus(word)}
	}
	if unified, ok := info["unifiedWindows"].(map[string]any); ok && len(unified) > 0 {
		names := slices.Sorted(maps.Keys(unified))
		out := make([]model.LimitWindow, 0, len(names))
		for _, name := range names {
			w, ok := unified[name].(map[string]any)
			if !ok {
				continue
			}
			next := window(name, w["status"], w["resetsAt"])
			if used, ok := w["utilization"].(float64); ok {
				next.Percent, next.HasPercent = int(math.Round(used*100)), true
			}
			out = append(out, next)
		}
		return out
	}
	name, _ := info["rateLimitType"].(string)
	if name == "" {
		return nil
	}
	return []model.LimitWindow{window(name, info["status"], info["resetsAt"])}
}

// claude's windows by its own names, in words and length, as the sdk's
// types and 2.1.331's events name them.
var claudeWindows = map[string]struct {
	label   string
	minutes int64
}{
	"five_hour":                  {"5-hour", 300},
	"seven_day":                  {"Weekly", 10080},
	"seven_day_opus":             {"Weekly, Opus", 10080},
	"seven_day_sonnet":           {"Weekly, Sonnet", 10080},
	"seven_day_oauth_apps":       {"Weekly, apps", 10080},
	"seven_day_overage_included": {"Weekly, overage included", 10080},
	"overage":                    {"Overage", 0},
}

// claudeWindow is a window's name in words and its length in minutes. one
// it does not know keeps claude's own name, made readable, with the length
// its five_hour or seven_day prefix gives.
func claudeWindow(name string) (string, int64) {
	if known, ok := claudeWindows[name]; ok {
		return known.label, known.minutes
	}
	var minutes int64
	switch {
	case strings.HasPrefix(name, "five_hour"):
		minutes = 300
	case strings.HasPrefix(name, "seven_day"):
		minutes = 10080
	}
	return readable(name), minutes
}

// claudeStatus is where a window stands, in words: nothing for allowed, and
// an unfamiliar word made readable.
func claudeStatus(status string) string {
	switch status {
	case "", "allowed":
		return ""
	case "allowed_warning":
		return "near the limit"
	case "rejected":
		return "limit reached"
	}
	return readable(status)
}

// readable is one of claude's names as words: its underscores as spaces, its
// first letter a capital.
func readable(name string) string {
	words := strings.ReplaceAll(name, "_", " ")
	if words == "" {
		return ""
	}
	return strings.ToUpper(words[:1]) + words[1:]
}

// backgroundChanged reports a background_tasks_changed snapshot to the sink as
// the whole list. each snapshot carries every task still running (claude code
// 2.1.318: one on every change, down to an empty list; capability report,
// 2026-11-10). tasks carry no start time, so a task's start is when the
// adapter first saw it, kept across snapshots.
func (r *runtime) backgroundChanged(raw map[string]any) {
	tasks, _ := raw["tasks"].([]any)
	now := time.Now().UTC()
	r.mu.Lock()
	seen := make(map[string]time.Time, len(tasks))
	jobs := make([]model.BackgroundJob, 0, len(tasks))
	for _, entry := range tasks {
		task, ok := entry.(map[string]any)
		if !ok {
			continue
		}
		id, _ := task["task_id"].(string)
		if id == "" {
			continue
		}
		description, _ := task["description"].(string)
		kind, _ := task["task_type"].(string)
		started, ok := r.backgroundSeen[id]
		if !ok {
			started = now
		}
		seen[id] = started
		jobs = append(jobs, model.BackgroundJob{ID: id, Description: description, Kind: kind, StartedAt: started})
	}
	r.backgroundSeen = seen
	r.mu.Unlock()
	r.sink.Background(jobs)
}

// askMCP asks the shim for the servers. one ask is in flight at a time; one
// wanted meanwhile follows it.
func (r *runtime) askMCP() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.askMCPLocked()
}

// askMCPLocked is askMCP for callers holding r.mu.
func (r *runtime) askMCPLocked() {
	if r.gone {
		return
	}
	if r.mcpAsking {
		r.mcpAgain = true
		return
	}
	r.mcpNext++
	if err := r.send(&mcpFrame{Type: "mcp_status", ID: fmt.Sprintf("mcp-%d", r.mcpNext)}); err != nil {
		dl.Warnf("asking claude shim for '%s' for its MCP servers: %v", r.nativeID, err)
		return
	}
	r.mcpAsking = true
}

// mcpAnswered reports claude's answer as the whole list, and asks again while
// a server is still connecting.
func (r *runtime) mcpAnswered(frame *shimFrame) {
	r.mu.Lock()
	r.mcpAsking = false
	again := r.mcpAgain
	r.mcpAgain = false
	if frame.Error != "" {
		dl.Warnf("claude shim for '%s' could not report its MCP servers: %s", r.nativeID, frame.Error)
		if again {
			r.askMCPLocked()
		}
		r.mu.Unlock()
		return
	}
	servers, statuses := claudeMCP(frame.Servers)
	r.mcpStatuses = statuses
	connecting := slices.ContainsFunc(servers, func(s model.MCPServer) bool { return s.Status == model.MCPConnecting })
	settle := false
	if connecting && r.mcpSettles < mcpSettleTries {
		r.mcpSettles++
		settle = !again
	} else if !connecting {
		r.mcpSettles = 0
	}
	if again {
		r.askMCPLocked()
	}
	r.mu.Unlock()
	r.sink.MCPServers(servers)
	if settle {
		time.AfterFunc(mcpSettle, r.askMCP)
	}
}

// claudeStatuses maps claude's server statuses to mega's.
var claudeStatuses = map[string]string{
	"connected":  model.MCPConnected,
	"pending":    model.MCPConnecting,
	"failed":     model.MCPFailed,
	"needs-auth": model.MCPNeedsSignIn,
	"disabled":   model.MCPDisabled,
}

// claudeMCP reads an mcpServerStatus() answer: each server's name, status,
// error and tools. claude code 2.1.318 gives a tool's name but no description
// (capability report, 2026-11-12); one that does is shown. the statuses in
// claude's own words come back too, by name, to compare with a turn's init.
func claudeMCP(raw any) ([]model.MCPServer, map[string]string) {
	list, _ := raw.([]any)
	servers := make([]model.MCPServer, 0, len(list))
	statuses := make(map[string]string, len(list))
	for _, entry := range list {
		s, ok := entry.(map[string]any)
		if !ok {
			continue
		}
		name, _ := s["name"].(string)
		if name == "" {
			continue
		}
		native, _ := s["status"].(string)
		statuses[name] = native
		server := model.MCPServer{Name: name}
		server.Error, _ = s["error"].(string)
		if status, ok := claudeStatuses[native]; ok {
			server.Status = status
		} else {
			server.Status = model.MCPFailed
			if server.Error == "" {
				server.Error = fmt.Sprintf("claude reported the status '%s'", native)
			}
		}
		tools, _ := s["tools"].([]any)
		for _, t := range tools {
			tool, ok := t.(map[string]any)
			if !ok {
				continue
			}
			toolName, _ := tool["name"].(string)
			if toolName == "" {
				continue
			}
			description, _ := tool["description"].(string)
			server.Tools = append(server.Tools, model.MCPTool{Name: toolName, Description: harness.FirstLine(description)})
		}
		servers = append(servers, server)
	}
	harness.SortMCP(servers)
	return servers, statuses
}

// initMCPStatuses is the statuses a system/init gives its MCP servers, in
// claude's own words, by name.
func initMCPStatuses(raw map[string]any) map[string]string {
	list, _ := raw["mcp_servers"].([]any)
	statuses := make(map[string]string, len(list))
	for _, entry := range list {
		s, ok := entry.(map[string]any)
		if !ok {
			continue
		}
		if name, _ := s["name"].(string); name != "" {
			statuses[name], _ = s["status"].(string)
		}
	}
	return statuses
}

// survivorGrace is how long the shim's exit waits for the processes in its
// group to go; a test shortens it.
var survivorGrace = 5 * time.Second

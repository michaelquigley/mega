package service

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/michaelquigley/mega/internal/events"
	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/registry"
)

// transient runtime states the service reports alongside the recorded ones.
const (
	StateStarting = "starting"
	StateRunning  = model.RuntimeRunning
	StateStopping = "stopping"
)

// ConversationView is a conversation as the service currently knows it: the
// recorded identity plus what lives only in memory, such as the pending set.
type ConversationView struct {
	model.Conversation

	// State is the runtime as the service sees it now: none, starting, running,
	// stopping, or unsupervised.
	State      string
	TurnActive bool
	// Interrupting says an interrupt has begun and the turn has not yet
	// ended: answers that would let work go on are refused meanwhile.
	Interrupting bool
	// TurnStartedAt is when the turn in flight began, from memory; zero when
	// no turn is active.
	TurnStartedAt time.Time
	// InstructedAt is when the operator last instructed the conversation,
	// the time of the newest prompt mega sent it; zero when none was. it is
	// a fact about the operator, never attention.
	InstructedAt time.Time
	// PendingAt is when each pending request was recorded, by request id: its
	// request event's own time, held in memory beside the pending set.
	PendingAt map[string]time.Time
	// Background is the work the runtime keeps running outside a turn, from
	// memory; empty when none, or when there is no runtime to ask.
	Background []model.BackgroundJob
	// MCPServers are the runtime's MCP servers, from memory, and MCPReported
	// says the runtime has reported them; both are empty with no runtime.
	MCPServers  []model.MCPServer
	MCPReported bool
	// Context is how much of the model's context window the session held at
	// the runtime's last report, with when it arrived; nil when no runtime
	// has reported one since mega started. a runtime that stops leaves it.
	Context *model.ContextUse
	Facts   *model.RuntimeFacts
	// EnvironmentStale says the running runtime would start in another
	// environment now: its project's activation, or the fingerprint of the
	// project's latest resolution, has changed since it started. it is
	// computed on every read; the runtime keeps what it started with.
	EnvironmentStale bool
	// Environment is what the running runtime was launched with, as names
	// and fingerprints; absent when no runtime runs.
	Environment *model.EnvironmentFacts
	Pending     []model.Request

	// Attention is computed from the facts above every time it is read, and
	// AttentionAt is when the fact behind it happened: the oldest pending
	// request, or the unread output.
	Attention   string
	AttentionAt time.Time

	// TurnAsked and TurnRan are what the turn in flight asked for and, once
	// its first output has arrived, ran with; nil when no turn is in flight,
	// and TurnRan before then. a finished turn carries its own on its
	// turn_end event. TurnDiffers names where TurnRan is not what was
	// asked for, as a turn_end's record does.
	TurnAsked   *model.TurnSettings
	TurnRan     *model.TurnSettings
	TurnDiffers []string
}

// live is the in-memory side of one conversation. the pending set lives here
// and nowhere else: it dies with the runtime and is never rebuilt from the log.
//
// two kinds of state live here. state, turnActive, facts and pending are what
// browsers see, and change once the event behind them is recorded. runtime,
// inc, busy and releasing describe the process and the operations on it.
type live struct {
	id        string
	log       *events.Log
	seen      map[string]bool // native ids already in the log
	runtime   harness.Runtime
	inc       *incarnation // the current runtime's identity; nil when none
	busy      bool         // a start is under way
	releasing bool         // the current runtime has been asked to stop
	// refused is a wrong-session report that arrived while the runtime was
	// still launching, with no runtime yet to stop; the launch applies it as
	// soon as Launch returns, before any prompt.
	refused   *model.Event
	switching bool // a permission mode or model change is waiting on the runtime

	state      string // displayed: "", starting, running, or stopping
	turnActive bool
	// unstarted holds the prompts sent to an idle runtime, by message
	// identity, whose turn has not been declared yet: for that moment the
	// work is the runtime's and not yet on the page, and an archive must not
	// release it. a turn's start covers every prompt sent before it, and its
	// end, or the runtime's, leaves none; a prompt the harness refused or
	// handled leaves only itself. it lives only here, and is never shown.
	unstarted map[string]bool
	// turnStartedAt is when the turn in flight began; zero when none is. it
	// lives only here, beside turnActive, and is never stored.
	turnStartedAt time.Time
	// turnAsked is what the turn in flight asked for, and turnRan what it ran
	// with, kept at its first output (ranLocked); both go on its turn_end.
	turnAsked model.TurnSettings
	turnRan   *model.TurnSettings
	// background is the work the runtime keeps running outside a turn, as it
	// last reported it; it goes with the runtime.
	background []model.BackgroundJob
	// mcp is the runtime's MCP servers as it last reported them, and
	// mcpReported whether it has reported any yet; they go with the
	// runtime, and are never attention.
	mcp         []model.MCPServer
	mcpReported bool
	// context is the context use a runtime last reported, with when it
	// arrived. unlike the facts above it outlives the runtime, while mega
	// runs, and it is never recorded or attention.
	context      *model.ContextUse
	facts        *model.RuntimeFacts
	pending      []*model.Request
	pendingAt    map[string]time.Time // when each pending request was recorded
	answering    map[string]bool      // listed requests whose answer is on its way to the harness
	interrupting bool                 // an interrupt has begun, and a turn or a request is still outstanding

	// fault follows whether the last runtime ended badly or failed to launch.
	fault bool

	// the newest agent output in the log, for attention and needs-you order.
	newestOutputSeq int64
	newestOutputAt  time.Time

	// instructedAt is when the operator last instructed the conversation:
	// the time of the newest prompt mega sent it, a launch's opening one or
	// any after, or of the newest answer to a question. the event is the
	// record; this is read from the log as it is opened and moved as a line
	// is recorded, both by instructs. zero when nothing ever instructed it
	// through mega.
	instructedAt time.Time
}

// noteOutput follows the log in recording order, both on append and on open.
func (l *live) noteOutput(ev *model.Event) {
	switch ev.Kind {
	case model.EventAssistant, model.EventToolUse, model.EventToolResult:
		l.newestOutputSeq, l.newestOutputAt = ev.Seq, ev.At
	}
}

// instructs reports whether an event in the log instructs its
// conversation. a prompt mega sent does: a user event mega recorded itself,
// which carries no harness payload. a prompt a harness reported, live or
// imported, carries its own and does not count; an imported one's time is
// when mega imported it. so does a question answered: its resolution, with
// the outcome answered, by a choice or by an answer of one's own, and by a
// pi dialog's dismissal, which is recorded as answered. an approval, allowed
// or denied, does not, nor a question that ended any other way.
func instructs(ev *model.Event) bool {
	switch ev.Kind {
	case model.EventUser:
		return ev.Origin == model.OriginManaged && ev.Raw == nil
	case model.EventRequestResolved:
		return ev.Req != nil && ev.Req.Kind == model.RequestQuestion && ev.Req.Outcome == model.OutcomeAnswered
	}
	return false
}

// incarnation tells one runtime's callbacks from a later runtime's, so a late
// call from a runtime that has been replaced changes nothing.
type incarnation struct {
	exited chan struct{}
	// launched is closed once its launch has returned, or was refused at the
	// last check: a shutdown that began meanwhile waits for it.
	launched chan struct{}
	// env is the environment the runtime was launched with, as names and
	// fingerprints, recorded with its started report.
	env *model.EnvironmentFacts
	// version is what the harness's --version printed just before the
	// launch, used when its started report names none.
	version string
	// wrong latches a report of another session than the one bound: from
	// then on nothing this runtime reports is recorded or offered, only its
	// exit and its settlements.
	wrong bool
	// fault is what was wrong with its exit (releaseFault), set before exited
	// is closed; empty when nothing was.
	fault string
}

// errClosed refuses a read once Close has let the record go, in the moment
// before the HTTP server stops: nothing is kept to answer one from.
var errClosed = newError(CodeUnavailable, "the service is shutting down")

// lockOpen takes s.mu for a read, and refuses the read once Close has let
// the record go, leaving s.mu as it found it.
func (s *Service) lockOpen() error {
	s.mu.Lock()
	if s.logsClosed {
		s.mu.Unlock()
		return errClosed
	}
	return nil
}

// liveLocked returns the conversation's live state, opening its log on first
// use. once Close has closed the logs it opens none again: a read
// acknowledgment in the moment before the HTTP server stops is refused as
// unavailable, rather than read from disk past what was confirmed. callers
// hold s.mu.
func (s *Service) liveLocked(conversationID string) (*live, error) {
	if l := s.live[conversationID]; l != nil {
		return l, nil
	}
	if s.logsClosed {
		return nil, errClosed
	}
	log, err := events.Open(s.logPath(conversationID))
	if err != nil {
		return nil, err
	}
	evs, err := log.Since(0)
	if err != nil {
		log.Close()
		return nil, err
	}
	l := &live{id: conversationID, log: log, seen: make(map[string]bool), pendingAt: make(map[string]time.Time), answering: make(map[string]bool), unstarted: make(map[string]bool)}
	for _, ev := range evs {
		if ev.NativeID != "" {
			l.seen[ev.NativeID] = true
		}
		l.noteOutput(ev)
		if instructs(ev) {
			l.instructedAt = ev.At
		}
		if ev.Kind != model.EventRuntime {
			continue
		}
		l.noteRuntime(ev.Status)
	}
	s.live[conversationID] = l
	return l, nil
}

func (l *live) hasRecorded(ev *model.Event) bool {
	return ev.NativeID != "" && l.seen[ev.NativeID]
}

// record appends an event and announces it. an event whose native identity is
// already in the log is skipped, including an echo of a snapshot message. callers hold s.mu.
func (s *Service) record(l *live, ev *model.Event) {
	if l.hasRecorded(ev) {
		return
	}
	if ev.Origin == "" {
		ev.Origin = model.OriginService
	}
	s.appendEvent(l.id, l.log, ev)
	l.noteOutput(ev)
	if instructs(ev) {
		l.instructedAt = ev.At
	}
	if ev.NativeID != "" {
		l.seen[ev.NativeID] = true
	}
	s.publish(Update{ConversationID: l.id, Event: ev})
}

// appendEvent writes one event to a log. once the service has closed nothing
// more is written, as update refuses, whatever was still in flight. a write
// that fails never returns: it ends the process (failed). callers hold s.mu.
func (s *Service) appendEvent(id string, log *events.Log, ev *model.Event) {
	if s.logsClosed {
		return
	}
	var err error
	if s.failRecord != nil {
		err = s.failRecord(ev)
	}
	if err == nil {
		err = log.Append(ev)
	}
	if err != nil {
		s.failed(fmt.Errorf("recording event for '%s': %w", id, err))
	}
}

// changed tells subscribers to re-read mega's state after a change that lives
// in memory, such as runtime state or the pending set. callers hold s.mu.
func (s *Service) changed() {
	s.publish(Update{StateChanged: true})
}

// transition is the only way the displayed runtime state changes. it records
// the runtime event first, then shows the new state, applies apply (which may
// be nil) and announces the change. callers hold s.mu.
func (s *Service) transition(l *live, ev *model.Event, state string, apply func()) {
	ev.Kind = model.EventRuntime
	s.record(l, ev)
	l.state = state
	l.noteRuntime(ev.Status)
	if apply != nil {
		apply()
	}
	s.changed()
}

// noteRuntime follows the runtime fault for attention, in recording order.
func (l *live) noteRuntime(status string) {
	switch status {
	case model.StatusStarted, model.StatusStopped:
		l.fault = false
	case model.StatusError:
		l.fault = true
	}
}

// failedLaunch records a launch that failed, whatever failed, as one error.
// callers hold s.mu.
func (s *Service) failedLaunch(l *live, reason error) {
	s.transition(l, &model.Event{Status: model.StatusError, Text: fmt.Sprintf("the launch failed: %s", recordable(reason))}, "", nil)
}

// beginStopLocked asks the current runtime to stop, once: interrupt if work or
// a request is outstanding, then close input. callers hold s.mu.
func (s *Service) beginStopLocked(l *live, ev *model.Event) {
	if l.runtime == nil || l.releasing {
		return
	}
	l.releasing = true
	s.transition(l, ev, StateStopping, nil)
	go releaseRuntime(l.runtime, l.turnActive || len(l.pending) > 0)
}

// suspendedIn is the ids of the suspended projects in doc.
func suspendedIn(doc *registry.Document) map[string]bool {
	suspended := make(map[string]bool)
	for _, project := range doc.Projects {
		if project.Suspended {
			suspended[project.ID] = true
		}
	}
	return suspended
}

// viewLocked joins a recorded conversation with its live state. callers hold s.mu.
func (s *Service) viewLocked(conv model.Conversation) ConversationView {
	return s.viewInLocked(conv, suspendedIn(s.reg.Snapshot())[conv.ProjectID])
}

// viewInLocked is viewLocked for a caller that knows whether the
// conversation's project is suspended. a suspended project's conversations ask
// for no attention, whatever their logs hold. the rest of the view is as it
// is: a runtime recorded running or unsupervised still shows as one. callers
// hold s.mu.
func (s *Service) viewInLocked(conv model.Conversation, suspended bool) ConversationView {
	view := ConversationView{Conversation: conv, State: conv.Runtime}
	if view.State == "" {
		view.State = model.RuntimeNone
	}
	l := s.live[conv.ID]
	view.Attention = model.AttentionIdle
	if !suspended {
		view.Attention, view.AttentionAt = l.attention(conv)
	}
	if l == nil {
		return view
	}
	view.LastSeq = l.log.LastSeq()
	if l.state != "" {
		view.State = l.state
	}
	view.TurnActive = l.turnActive
	view.Interrupting = l.interrupting
	if l.turnActive {
		view.TurnStartedAt = l.turnStartedAt
	}
	view.InstructedAt = l.instructedAt
	// a copy, so a reader of the view can never change the service's facts.
	view.Facts = cloneFacts(l.facts)
	if l.runtime != nil && view.Facts != nil {
		view.Environment = view.Facts.Environment
		view.EnvironmentStale = s.envStaleLocked(conv, l.facts.Environment)
	}
	view.Background = slices.Clone(l.background)
	view.MCPServers, view.MCPReported = cloneMCP(l.mcp), l.mcpReported
	if l.context != nil {
		use := *l.context
		view.Context = &use
	}
	if l.turnActive {
		asked := l.turnAsked
		view.TurnAsked = &asked
		if l.turnRan != nil {
			ran := *l.turnRan
			view.TurnRan = &ran
			view.TurnDiffers = s.differs(conv.Harness, asked, ran)
		}
	}
	view.Pending = make([]model.Request, 0, len(l.pending))
	view.PendingAt = make(map[string]time.Time, len(l.pending))
	for _, req := range l.pending {
		// a copy, payload and all: the pending set stays the service's own.
		view.Pending = append(view.Pending, req.Clone())
		view.PendingAt[req.ID] = l.pendingAt[req.ID]
	}
	return view
}

// attention is computed from confirmed facts, in order: a pending request; an
// archived conversation, which raises none; an unsupervised runtime, uncertain
// and never shown as running or idle; a turn in flight; a runtime that ended
// badly; recorded agent output past the reading position; and otherwise idle.
// reading never resolves a request. callers hold s.mu.
func (l *live) attention(conv model.Conversation) (string, time.Time) {
	if l != nil && len(l.pending) > 0 {
		var oldest time.Time
		for _, req := range l.pending {
			if at := l.pendingAt[req.ID]; oldest.IsZero() || at.Before(oldest) {
				oldest = at
			}
		}
		return model.AttentionRequest, oldest
	}
	switch {
	case !conv.ArchivedAt.IsZero():
		// archived: at rest and off the active list, whatever its log holds.
		return model.AttentionIdle, time.Time{}
	case conv.Runtime == model.RuntimeUnsupervised:
		return model.AttentionUnsupervised, time.Time{}
	case l == nil:
		return model.AttentionIdle, time.Time{}
	case l.turnActive:
		return model.AttentionRunning, time.Time{}
	case l.fault:
		return model.AttentionError, time.Time{}
	case l.newestOutputSeq > conv.ReadSeq:
		return model.AttentionUnread, l.newestOutputAt
	default:
		return model.AttentionIdle, time.Time{}
	}
}

// errNoSession refuses to launch a conversation the registry holds no
// session for, whatever left it without one: only its creation launches a
// new session, once.
var errNoSession = newError(CodeConflict, "this conversation has no recorded session, so mega will not launch it; remove it, and if the harness made a session, adopt it under 'Adopt a session'")

// takePending removes a request from the pending set. callers hold s.mu.
func (l *live) takePending(requestID string) (*model.Request, bool) {
	i := slices.IndexFunc(l.pending, func(r *model.Request) bool { return r.ID == requestID })
	if i < 0 {
		return nil, false
	}
	req := l.pending[i]
	l.pending = slices.Delete(l.pending, i, i+1)
	delete(l.pendingAt, requestID)
	delete(l.answering, requestID)
	return req, true
}

// resolve records a request's resolution. callers hold s.mu.
func (s *Service) resolve(l *live, req *model.Request, outcome string) {
	s.record(l, &model.Event{
		Kind: model.EventRequestResolved,
		Text: outcome,
		Req:  &model.Request{ID: req.ID, Kind: req.Kind, Outcome: outcome},
	})
}

// conversationLocked finds a recorded conversation. callers hold s.mu.
func (s *Service) conversationLocked(id string) (model.Conversation, error) {
	for _, conv := range s.reg.Snapshot().Conversations {
		if conv.ID == id {
			return conv, nil
		}
	}
	return model.Conversation{}, newError(CodeNotFound, fmt.Sprintf("no conversation '%s'", id))
}

// updateConversation changes one recorded conversation. it refuses only a
// conversation that does not exist, and any write once the service has
// closed. callers hold s.mu.
func (s *Service) updateConversation(id string, fn func(*model.Conversation)) error {
	return s.update(func(doc *registry.Document) error {
		i := slices.IndexFunc(doc.Conversations, func(c model.Conversation) bool { return c.ID == id })
		if i < 0 {
			return newError(CodeNotFound, fmt.Sprintf("no conversation '%s'", id))
		}
		fn(&doc.Conversations[i])
		return nil
	})
}

// sink receives one runtime incarnation's output.
type sink struct {
	s   *Service
	l   *live
	inc *incarnation
}

// current reports whether this sink's runtime is still the conversation's.
// callers hold s.mu.
func (k *sink) current() bool {
	return k.l.inc == k.inc && k.s.live[k.l.id] == k.l
}

// relays is whether what this runtime reports reaches the conversation: it is
// current, and it has not reported another session than the one bound.
func (k *sink) relays() bool {
	return k.current() && !k.inc.wrong
}

// Event records what the runtime reported. a transition the browser sees (a
// turn starting or ending, the runtime's facts) takes effect once its event
// is recorded.
func (k *sink) Event(ev *model.Event) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.relays() {
		return
	}
	l := k.l
	if l.hasRecorded(ev) {
		return
	}
	if ev.Kind == model.EventRuntime && ev.Status == model.StatusStarted {
		k.started(ev)
		return
	}
	if ev.Kind == model.EventRuntime && ev.Status == model.StatusModeChanged {
		s.harnessModeChanged(l, ev)
		return
	}
	if ev.Kind == model.EventRuntime && ev.Status == model.StatusModelChanged {
		s.harnessModelChanged(l, ev)
		return
	}
	if ev.Kind == model.EventTurnEnd && l.turnActive {
		// the turn's own record of what it asked for and ran with.
		ev.Turn = s.turnRecordLocked(l)
	}
	s.record(l, ev)
	switch ev.Kind {
	case model.EventAssistant, model.EventToolUse, model.EventToolResult:
		// no message opens a turn: only the harness's start does
		// (TurnStarted). the first output of a turn under way settles what it
		// runs with.
		if l.turnActive && l.turnRan == nil {
			s.ranLocked(l)
			s.changed()
		}
	case model.EventTurnEnd:
		s.turnEndedLocked(l)
	}
	if !l.turnActive && l.newestOutputSeq == ev.Seq {
		s.changed()
	}
}

// TurnStarted opens a turn, the one way one opens: the harness has said it
// started one. the turn is in flight from now, and keeps what it asks for:
// the conversation's request as it stands now, which every launch and, for
// codex, every prompt passes. nothing is recorded for it. a start while a
// turn is open changes nothing, as pi's agent_start for each retry inside
// one run.
func (k *sink) TurnStarted() {
	s, l := k.s, k.l
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.relays() {
		return
	}
	clear(l.unstarted)
	if l.turnActive {
		return
	}
	l.turnActive, l.turnStartedAt = true, time.Now().UTC()
	l.turnAsked, l.turnRan, l.interrupting = model.TurnSettings{}, nil, false
	if conv, err := s.conversationLocked(l.id); err == nil {
		l.turnAsked = model.TurnSettings{Model: conv.Model, Effort: conv.Effort, Mode: conv.PermissionMode}
	}
	s.changed()
}

// turnEndedLocked is what a recorded turn end does to memory, wherever it
// came from: the turn is over, its settings and interrupt with it.
// callers hold s.mu and have recorded the turn_end.
func (s *Service) turnEndedLocked(l *live) {
	l.turnActive, l.turnStartedAt = false, time.Time{}
	clear(l.unstarted)
	l.turnAsked, l.turnRan = model.TurnSettings{}, nil
	l.interrupting = false
	s.changed()
}

// started shows the runtime running once it reports the session it holds, and
// stops a runtime bound to a different session than the conversation's:
// resuming anything but the exact identity is never acceptable. callers hold
// s.mu.
func (k *sink) started(ev *model.Event) {
	s, l := k.s, k.l
	conv, err := s.conversationLocked(l.id)
	if err != nil {
		return
	}
	bound := conv.NativeID
	if ev.Facts != nil && ev.Facts.Session != "" && bound != "" && ev.Facts.Session != bound {
		k.inc.wrong = true
		refusal := &model.Event{
			Status: model.StatusError,
			Text:   fmt.Sprintf("the runtime reported session '%s', but the launch expected '%s'", ev.Facts.Session, bound),
		}
		if l.runtime == nil {
			// still launching (an adapter may report before Launch returns):
			// held until the runtime is in hand, never dropped.
			if l.refused == nil {
				l.refused = refusal
			}
			return
		}
		s.beginStopLocked(l, refusal)
		return
	}
	// the start records what it was launched with, as names and
	// fingerprints only, and where its version stands against the tested
	// range: the history's started line is marked by it.
	withEnv := model.RuntimeFacts{}
	if ev.Facts != nil {
		withEnv = *ev.Facts
	}
	if k.inc.env != nil {
		withEnv.Environment = k.inc.env
	}
	if withEnv.Version == "" {
		withEnv.Version = k.inc.version
	}
	withEnv.Standing, withEnv.VersionNote = harness.Stand(conv.Harness, withEnv.Version)
	withEnv.Tested = harness.Tested[conv.Harness].String()
	ev.Facts = cloneFacts(&withEnv)
	// the facts the service keeps are its own: the event goes to every
	// subscriber, and none of them may reach what later reads show.
	facts := cloneFacts(ev.Facts)
	// a release asked for before the runtime reported (an idle start's report
	// can take half a second) keeps the stopping it recorded: the runtime is
	// on its way out, and only its exit settles it.
	state := StateRunning
	if l.releasing || l.refused != nil {
		state = l.state
	}
	s.transition(l, ev, state, func() { l.facts = facts })
}

// MCPServers replaces the runtime's list of MCP servers. like background
// jobs it is held in memory beside the runtime's facts, never recorded, and
// shown as it changes; it is not attention, so a server that failed or needs
// signing in never puts a conversation in the needs-you list. an unchanged
// list announces nothing.
func (k *sink) MCPServers(servers []model.MCPServer) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.relays() {
		return
	}
	if k.l.mcpReported && slices.EqualFunc(k.l.mcp, servers, sameMCPServer) {
		return
	}
	k.l.mcp, k.l.mcpReported = cloneMCP(servers), true
	s.changed()
}

// Context keeps the context use the runtime reported, with when it arrived.
// like the MCP servers it is held in memory, never recorded and never
// attention; unlike them it stays when the runtime exits, so a stopped
// conversation still shows its last figure, and its time.
func (k *sink) Context(use model.ContextUse) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.relays() {
		return
	}
	use.At = time.Now().UTC()
	k.l.context = &use
	s.changed()
}

// Limits merges the windows of a plan's limits the runtime reported into
// what is held for its harness, each with when it arrived. like the context
// use it is held in memory, never recorded and never attention; it belongs
// to the harness, not the conversation, so a runtime's exit leaves it, and
// the newest report of each window stands, from whichever conversation.
func (k *sink) Limits(windows []model.LimitWindow) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.relays() || len(windows) == 0 {
		return
	}
	conv, err := s.conversationLocked(k.l.id)
	if err != nil {
		return
	}
	held := s.limits[conv.Harness]
	if held == nil {
		held = make(map[string]model.LimitWindow)
		s.limits[conv.Harness] = held
	}
	at := time.Now().UTC()
	for _, w := range windows {
		var was *model.LimitWindow
		if prior, ok := held[w.ID]; ok {
			was = &prior
		}
		next := model.MergeLimit(was, w)
		next.At = at
		held[w.ID] = next
	}
	s.changed()
}

// limitsLocked is a harness's held windows in id order, a copy. callers
// hold s.mu.
func (s *Service) limitsLocked(name string) []model.LimitWindow {
	held := s.limits[name]
	if len(held) == 0 {
		return nil
	}
	out := make([]model.LimitWindow, 0, len(held))
	for _, w := range held {
		out = append(out, w)
	}
	slices.SortFunc(out, func(a, b model.LimitWindow) int { return strings.Compare(a.ID, b.ID) })
	return out
}

func sameMCPServer(a, b model.MCPServer) bool {
	return a.Name == b.Name && a.Status == b.Status && a.Error == b.Error && slices.Equal(a.Tools, b.Tools)
}

// cloneMCP copies a list, tools and all, so neither side can change the
// other's.
func cloneMCP(servers []model.MCPServer) []model.MCPServer {
	if servers == nil {
		return nil
	}
	out := make([]model.MCPServer, len(servers))
	for i, server := range servers {
		out[i] = server
		out[i].Tools = slices.Clone(server.Tools)
	}
	return out
}

// Background replaces the runtime's list of background jobs. it is held in
// memory beside turn_active, never recorded, and shown as it changes; it is
// not attention, so it never puts a conversation in the needs-you list.
func (k *sink) Background(jobs []model.BackgroundJob) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.relays() {
		return
	}
	k.l.background = slices.Clone(jobs)
	s.changed()
}

func (k *sink) Delta(text string) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if k.relays() {
		s.publish(Update{ConversationID: k.l.id, Delta: text})
	}
}

// Request makes a request answerable once its event is recorded.
func (k *sink) Request(kind string, payload any) string {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	req := &model.Request{ID: registry.NewID(), Kind: kind, Payload: payload}
	if !k.relays() {
		return req.ID
	}
	l := k.l
	// the event, which every subscriber receives, carries its own copy; the
	// pending set keeps the service's.
	published := req.Clone()
	recorded := &model.Event{Kind: model.EventRequest, Origin: model.OriginManaged, Text: kind, Req: &published}
	s.record(l, recorded)
	l.pending = append(l.pending, req)
	l.pendingAt[req.ID] = recorded.At
	s.changed()
	return req.ID
}

func (k *sink) Resolved(requestID, outcome string) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	if !k.current() {
		return
	}
	l := k.l
	i := slices.IndexFunc(l.pending, func(r *model.Request) bool { return r.ID == requestID })
	if i < 0 {
		return
	}
	s.settleLocked(l, l.pending[i], outcome)
}

// Exited settles everything the runtime left: its pending requests are
// aborted, the runtime is recorded as stopped (or as an error when it died
// mid-turn or unasked), and the conversation records no runtime. a runtime
// released with no turn in flight has stopped as asked even if it reports a
// failure status: claude 2.1.318 exits 1 when input closes after an
// interrupted turn. the status is kept in the text.
func (k *sink) Exited(err error) {
	s := k.s
	s.mu.Lock()
	defer s.mu.Unlock()
	defer close(k.inc.exited)
	if !k.current() {
		return
	}
	l := k.l
	left := l.outstanding()
	released := l.releasing
	l.runtime, l.inc, l.releasing = nil, nil, false
	s.retireRequestsLocked(l)
	ev := &model.Event{Status: model.StatusStopped}
	switch {
	case errors.Is(err, harness.ErrLeftRunning):
		// never a clean stop, asked for or not: something it started may still
		// be working.
		ev.Status, ev.Text = model.StatusError, fmt.Sprintf("the runtime exited but left processes running: %v", err)
	case l.turnActive:
		ev.Status, ev.Text = model.StatusError, "the runtime exited during a turn"
		if err != nil {
			ev.Text += fmt.Sprintf(": %v", err)
		}
	case only(err, harness.ErrUnchecked):
		// not a clean stop, and not a leak: the processes it started could not
		// be listed, so whether any outlived it is not known, and it says so.
		said := "stopped"
		if released {
			said = "released"
		}
		ev.Text = fmt.Sprintf("%s, but %v", said, err)
	case err != nil && released:
		ev.Text = fmt.Sprintf("released; the runtime reported: %v", err)
	case err != nil:
		ev.Status, ev.Text = model.StatusError, fmt.Sprintf("the runtime exited: %v", err)
	}
	k.inc.fault = releaseFault(left, ev, err)
	s.transition(l, ev, "", func() {
		l.turnActive, l.turnStartedAt, l.facts, l.background = false, time.Time{}, nil, nil
		clear(l.unstarted)
		l.mcp, l.mcpReported = nil, false
		l.turnAsked, l.turnRan = model.TurnSettings{}, nil
		l.interrupting = false
	})
	s.updateConversation(l.id, func(c *model.Conversation) { c.Runtime = model.RuntimeNone })
}

// retireRequestsLocked settles every request a runtime that has ended left
// pending as aborted, through settleLocked. callers hold s.mu.
func (s *Service) retireRequestsLocked(l *live) {
	for _, req := range slices.Clone(l.pending) {
		s.settleLocked(l, req, model.OutcomeAborted)
	}
}

// only is whether err is target alone: target itself, or errors joined whose
// every one is target. a runtime that could not check its processes and also
// reported something else is told by the other.
func only(err, target error) bool {
	if !errors.Is(err, target) {
		return false
	}
	if joined, ok := err.(interface{ Unwrap() []error }); ok {
		for _, e := range joined.Unwrap() {
			if !errors.Is(e, target) {
				return false
			}
		}
	}
	return true
}

// cloneFacts copies runtime facts with nothing mutable shared: the
// environment, and its changed names, are copied too. nil stays nil.
func cloneFacts(f *model.RuntimeFacts) *model.RuntimeFacts {
	if f == nil {
		return nil
	}
	c := *f
	if f.Environment != nil {
		env := *f.Environment
		env.Changed = slices.Clone(env.Changed)
		c.Environment = &env
	}
	return &c
}

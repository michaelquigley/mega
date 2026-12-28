package server

import (
	"net/http"
	"strconv"
	"time"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/service"
)

// ConversationView is the wire form of a conversation: its recorded identity,
// its runtime as the service sees it now, and its current pending set, which is
// the only source of answerable requests.
type ConversationView struct {
	ID        string
	ProjectID string
	// Name is the stored name, which may be empty: mega fills it only at a
	// launch with no type or working context, and on adoption. Title is what
	// the conversation is called (model.Conversation.Title).
	Name  string
	Title string
	// Types and WorkingContexts are the operator's names for what the
	// conversation is and what it is on, in order; each is [] for none.
	Types           []string
	WorkingContexts []string
	Harness         string
	NativeID        string
	Mode            string
	State           string
	TurnActive      bool
	// Interrupting says an interrupt has begun and the turn has not ended:
	// answers that would let work go on are refused meanwhile.
	Interrupting bool `dd:",+omitempty"`
	// TurnStartedAt is when the turn in flight began; absent when none is.
	TurnStartedAt time.Time `dd:",+omitempty"`
	// InstructedAt is when the operator last instructed the conversation,
	// with a prompt sent through mega; absent when none was.
	InstructedAt time.Time `dd:",+omitempty"`
	Attention    string
	// AttentionAt is when the fact behind Attention happened, which is what
	// orders the conversations that wait; absent where nothing does.
	AttentionAt time.Time `dd:",+omitempty"`
	ReadSeq     int64
	LastSeq     int64
	// ArchivedAt is when the conversation was archived; absent while it is
	// active.
	ArchivedAt time.Time `dd:",+omitempty"`
	// Model, Version and PermissionMode are what the running harness last
	// reported; absent with no runtime.
	Model          string `dd:",+omitempty"`
	Version        string `dd:",+omitempty"`
	PermissionMode string `dd:",+omitempty"`
	// SandboxReadOnly says the running harness reported a read-only sandbox
	// (codex); absent otherwise, and with no runtime.
	SandboxReadOnly bool `dd:",+omitempty"`
	// PermissionModeChoice, ModelChoice and EffortChoice are the request:
	// what every launch (and, for codex, every prompt) passes. they are
	// concrete; EffortChoice is empty only for a model that takes no effort
	// level, and PermissionModeChoice for a harness with no modes.
	PermissionModeChoice string `dd:",+omitempty"`
	ModelChoice          string `dd:",+omitempty"`
	EffortChoice         string `dd:",+omitempty"`
	// MCPProfile is the MCP profile every launch asks for; absent for none.
	// what the runtime then runs is MCP, below.
	MCPProfile string `dd:"mcp_profile,+omitempty"`
	// Effort is the effort the harness reported, where it reports one (codex).
	Effort string `dd:",+omitempty"`
	// TurnAsked and TurnRan are what the turn in flight asked for and, from
	// its first output, ran with. a finished turn carries both on its
	// turn_end event.
	TurnAsked   *model.TurnSettings `dd:",+omitempty"`
	TurnRan     *model.TurnSettings `dd:",+omitempty"`
	TurnDiffers []string            `dd:",+omitempty"`
	// Background is the work the runtime keeps running outside a turn;
	// absent when none.
	Background []*backgroundView `dd:",+omitempty"`
	// MCP counts the runtime's MCP servers by status; absent until it has
	// reported them, and with no runtime. the servers themselves are on
	// their own read.
	MCP *mcpSummaryView `dd:",+omitempty"`
	// Context is how much of the model's context window the session held at
	// its runtime's last report, and when that arrived; absent when no
	// runtime has reported one since mega started. it outlives the runtime.
	Context *contextView `dd:",+omitempty"`
	// Environment is what the running runtime was launched with, as names and
	// fingerprints; absent when no runtime runs. EnvironmentStale says it
	// would start in another environment now.
	Environment      *runtimeEnvironmentView `dd:",+omitempty"`
	EnvironmentStale bool                    `dd:",+omitempty"`
	Pending          []*requestView
}

// backgroundView is one background job: the harness's id for it, what it is,
// its kind, and when the adapter first saw it.
type backgroundView struct {
	ID          string
	Description string
	Kind        string
	StartedAt   time.Time `dd:",+omitempty"`
}

// contextView is a conversation's context use. Window is absent where the
// harness named none, and Percent, the share of the whole window, then means
// nothing. CompactAt and AutoCompact are Claude's: where it says it will
// compact the session, and whether it will.
type contextView struct {
	Tokens      int64
	Window      int64 `dd:",+omitempty"`
	Percent     int
	CompactAt   int64 `dd:",+omitempty"`
	AutoCompact bool  `dd:",+omitempty"`
	At          time.Time
}

type requestView struct {
	ID      string
	Kind    string
	Payload any `dd:",+opaque,+nullable"`
	// At is when the request was recorded: its request event's own time.
	At time.Time `dd:",+omitempty"`
}

func newConversationView(conv service.ConversationView) *ConversationView {
	view := &ConversationView{
		ID:              conv.ID,
		ProjectID:       conv.ProjectID,
		Name:            conv.Name,
		Title:           conv.Title(),
		Types:           names(conv.Types),
		WorkingContexts: names(conv.WorkingContexts),
		Harness:         conv.Harness,
		NativeID:        conv.NativeID,
		Mode:            conv.Mode,
		State:           conv.State,
		TurnActive:      conv.TurnActive,
		Interrupting:    conv.Interrupting,
		TurnStartedAt:   conv.TurnStartedAt,
		InstructedAt:    conv.InstructedAt,
		Attention:       conv.Attention,
		AttentionAt:     conv.AttentionAt,
		ReadSeq:         conv.ReadSeq,
		LastSeq:         conv.LastSeq,
		ArchivedAt:      conv.ArchivedAt,

		PermissionModeChoice: conv.PermissionMode,
		ModelChoice:          conv.Model,
		EffortChoice:         conv.Effort,
		MCPProfile:           conv.MCPProfile,
		TurnAsked:            conv.TurnAsked,
		TurnRan:              conv.TurnRan,
		TurnDiffers:          conv.TurnDiffers,
		Pending:              make([]*requestView, 0, len(conv.Pending)),
	}
	if conv.Facts != nil {
		view.Model, view.Version, view.PermissionMode = conv.Facts.Model, conv.Facts.Version, conv.Facts.PermissionMode
		view.Effort, view.SandboxReadOnly = conv.Facts.Effort, conv.Facts.SandboxReadOnly
	}
	if e := conv.Environment; e != nil {
		view.Environment = &runtimeEnvironmentView{Source: e.Source, Activation: e.Activation, Changed: append([]string{}, e.Changed...), Fingerprint: e.Fingerprint}
		view.EnvironmentStale = conv.EnvironmentStale
	}
	for _, job := range conv.Background {
		view.Background = append(view.Background, &backgroundView{ID: job.ID, Description: job.Description, Kind: job.Kind, StartedAt: job.StartedAt})
	}
	for _, req := range conv.Pending {
		view.Pending = append(view.Pending, &requestView{ID: req.ID, Kind: req.Kind, Payload: req.Payload, At: conv.PendingAt[req.ID]})
	}
	view.MCP = newMCPSummary(conv)
	if c := conv.Context; c != nil {
		view.Context = &contextView{Tokens: c.Tokens, Window: c.Window, Percent: c.Percent, CompactAt: c.CompactAt, AutoCompact: c.AutoCompact, At: c.At}
	}
	return view
}

type startConversationRequest struct {
	Harness         string
	Name            string
	Prompt          string
	PermissionMode  string
	Model           string
	Effort          string
	MCPProfile      string `dd:"mcp_profile"`
	Types           []string
	WorkingContexts []string
}

type permissionModeRequest struct {
	Mode string
}

type modelRequest struct {
	Model  string
	Effort string
}

// modelOptionView is one model a harness offers.
type modelOptionView struct {
	ID            string
	Resolved      string `dd:",+omitempty"`
	DisplayName   string `dd:",+omitempty"`
	Description   string `dd:",+omitempty"`
	Efforts       []string
	DefaultEffort string `dd:",+omitempty"`
	IsDefault     bool
}

// copyView is what a new conversation in the checkout copies from the
// harness's settings, as the launch dialog preselects it. NeedEffort says
// the copied model takes an effort level and there is none to copy: the
// operator chooses one.
type copyView struct {
	Model      string `dd:",+omitempty"`
	Effort     string `dd:",+omitempty"`
	Mode       string `dd:",+omitempty"`
	NeedEffort bool   `dd:",+omitempty"`
}

type modelsView struct {
	Version string `dd:",+omitempty"`
	Models  []*modelOptionView
	Copy    *copyView
}

// modeOutcomeView is the harness's answer to a switch: confirmed, refused or
// unconfirmed, with what it said.
type modeOutcomeView struct {
	Outcome string
	Message string `dd:",+omitempty"`
}

// updateConversationRequest is a conversation's name, types and working
// contexts, each whole: a list left out is a list emptied.
type updateConversationRequest struct {
	Name            string
	Types           []string
	WorkingContexts []string
}

// moveRequest names the sibling a conversation moves just before or just
// after, within its project.
type moveRequest struct {
	Before string
	After  string
}

type promptRequest struct {
	Text string
}

type readRequest struct {
	Seq int64
}

type answerRequest struct {
	RequestID string
	Decision  string
	Message   string
	Answers   map[string]string
}

// eventsView is a stretch of history, From through Through. native events are
// left out unless asked for, but the stretch covers them. Earlier is present
// for a read by turns: what lies before From.
type eventsView struct {
	Events  []*model.Event
	From    int64
	Through int64
	Earlier *earlierView `dd:",+omitempty"`
}

type earlierView struct {
	Turns  int
	Events int64
}

type sessionView struct {
	NativeID  string
	Preview   string
	CreatedAt time.Time `dd:",+omitempty"`
	UpdatedAt time.Time `dd:",+omitempty"`
}

// sessionsView is what discovery found: the sessions no conversation holds,
// and how many it left out because a conversation already holds them.
type sessionsView struct {
	Sessions []*sessionView
	Held     int
}

// lookView is how a session began and left off, bounded, for the adopt
// dialog alone (harness.Look). cut names the parts cut short.
type lookView struct {
	FirstPrompt string
	LastPrompt  string `dd:",+omitempty"`
	LastReply   string `dd:",+omitempty"`
	Prompts     int
	Cut         []string `dd:",+omitempty"`
}

type adoptRequest struct {
	Harness  string
	NativeID string
	Name     string
}

func (s *Server) discover(w http.ResponseWriter, r *http.Request) {
	found, err := s.svc.DiscoverHeld(r.PathValue("id"), r.URL.Query().Get("harness"))
	if err != nil {
		writeError(w, r, err)
		return
	}
	view := &sessionsView{Sessions: make([]*sessionView, 0, len(found.Sessions)), Held: found.Held}
	for _, session := range found.Sessions {
		view.Sessions = append(view.Sessions, &sessionView{NativeID: session.NativeID, Preview: session.Preview, CreatedAt: session.CreatedAt, UpdatedAt: session.UpdatedAt})
	}
	writeJSON(w, r, http.StatusOK, view)
}

// look reads how one session began and left off, for the adopt dialog. it
// is the operator's private transcript, so it is answered and never logged.
func (s *Server) look(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	look, err := s.svc.Look(r.PathValue("id"), query.Get("harness"), query.Get("session"))
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, &lookView{FirstPrompt: look.FirstPrompt, LastPrompt: look.LastPrompt, LastReply: look.LastReply, Prompts: look.Prompts, Cut: look.Cut})
}

func (s *Server) adopt(w http.ResponseWriter, r *http.Request) {
	var req adoptRequest
	if !readJSON(w, r, &req) {
		return
	}
	conv, err := s.svc.Adopt(r.PathValue("id"), req.Harness, req.NativeID, req.Name)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusCreated, newConversationView(conv))
}

func (s *Server) startConversation(w http.ResponseWriter, r *http.Request) {
	var req startConversationRequest
	if !readJSON(w, r, &req) {
		return
	}
	conv, err := s.svc.StartConversation(r.PathValue("id"), req.Harness, req.Name, req.Prompt, service.LaunchChoice{PermissionMode: req.PermissionMode, Model: req.Model, Effort: req.Effort, MCPProfile: req.MCPProfile, Types: req.Types, WorkingContexts: req.WorkingContexts})
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusCreated, newConversationView(conv))
}

func (s *Server) updateConversation(w http.ResponseWriter, r *http.Request) {
	var req updateConversationRequest
	if !readJSON(w, r, &req) {
		return
	}
	conv, err := s.svc.UpdateConversation(r.PathValue("id"), service.Naming{Name: req.Name, Types: req.Types, WorkingContexts: req.WorkingContexts})
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, newConversationView(conv))
}

func (s *Server) moveConversation(w http.ResponseWriter, r *http.Request) {
	var req moveRequest
	if !readJSON(w, r, &req) {
		return
	}
	if err := s.svc.MoveConversation(r.PathValue("id"), service.Place{Before: req.Before, After: req.After}); err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) deleteConversation(w http.ResponseWriter, r *http.Request) {
	if err := s.svc.RemoveConversation(r.PathValue("id")); err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// archiveConversation takes a conversation at rest off the active list.
func (s *Server) archiveConversation(w http.ResponseWriter, r *http.Request) {
	if err := s.svc.Archive(r.PathValue("id")); err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// reactivateConversation makes an archived conversation active again.
func (s *Server) reactivateConversation(w http.ResponseWriter, r *http.Request) {
	if err := s.svc.Reactivate(r.PathValue("id")); err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// getEvents reads history: ?turns=N for the newest N turns and the turn in
// flight, ?before=S&turns=N for the N turns before seq S (all of them without
// turns), or ?since=N for everything after seq N. native events come only
// with native=1.
func (s *Server) getEvents(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	var q service.HistoryQuery
	for _, field := range []struct {
		name string
		into *int64
	}{{"since", &q.Since}, {"before", &q.Before}} {
		if raw := query.Get(field.name); raw != "" {
			parsed, err := strconv.ParseInt(raw, 10, 64)
			if err != nil || parsed < 0 {
				writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: field.name + " must be a non-negative integer"})
				return
			}
			*field.into = parsed
		}
	}
	if raw := query.Get("turns"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 {
			writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "turns must be a positive integer"})
			return
		}
		q.Turns = parsed
	}
	if query.Get("since") != "" && (q.Turns > 0 || q.Before > 0) {
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "since reads everything after an event; it does not combine with turns or before"})
		return
	}
	switch raw := query.Get("native"); raw {
	case "", "0", "false":
	case "1", "true":
		q.Native = true
	default:
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "native must be 1 or 0"})
		return
	}
	h, err := s.svc.History(r.Context(), r.PathValue("id"), q)
	if r.Context().Err() != nil {
		// nobody is waiting for it any more.
		return
	}
	if err != nil {
		writeError(w, r, err)
		return
	}
	view := &eventsView{Events: h.Events, From: h.From, Through: h.Through}
	if view.Events == nil {
		view.Events = []*model.Event{}
	}
	if h.Windowed {
		view.Earlier = &earlierView{Turns: h.EarlierTurns, Events: h.EarlierEvents()}
	}
	writeJSON(w, r, http.StatusOK, view)
}

// invocationView is what an action invoked, for its expanded row: a shell
// command whole, or a tool's input as named fields. recorded is false where
// the adapter could not read it from the action's event, and summary is
// then all there is.
type invocationView struct {
	Tool     string
	Command  string             `dd:",+omitempty"`
	Fields   []*invocationField `dd:",+omitempty"`
	Recorded bool
	Summary  string `dd:",+omitempty"`
}

type invocationField struct {
	Name  string
	Value string
}

func (s *Server) getInvocation(w http.ResponseWriter, r *http.Request) {
	seq, err := strconv.ParseInt(r.PathValue("seq"), 10, 64)
	if err != nil || seq < 1 {
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "seq must be a positive integer"})
		return
	}
	inv, err := s.svc.Invocation(r.PathValue("id"), seq)
	if err != nil {
		writeError(w, r, err)
		return
	}
	view := &invocationView{Tool: inv.Tool, Command: inv.Command, Recorded: inv.Recorded, Summary: inv.Summary}
	for _, f := range inv.Fields {
		view.Fields = append(view.Fields, &invocationField{Name: f.Name, Value: f.Value})
	}
	writeJSON(w, r, http.StatusOK, view)
}

func (s *Server) prompt(w http.ResponseWriter, r *http.Request) {
	var req promptRequest
	if !readJSON(w, r, &req) {
		return
	}
	s.command(w, r, s.svc.Prompt(r.PathValue("id"), req.Text))
}

func (s *Server) answer(w http.ResponseWriter, r *http.Request) {
	var req answerRequest
	if !readJSON(w, r, &req) {
		return
	}
	answer := harness.Answer{Decision: req.Decision, Message: req.Message, Answers: req.Answers}
	s.command(w, r, s.svc.Answer(r.PathValue("id"), req.RequestID, answer))
}

func (s *Server) read(w http.ResponseWriter, r *http.Request) {
	var req readRequest
	if !readJSON(w, r, &req) {
		return
	}
	s.command(w, r, s.svc.Read(r.PathValue("id"), req.Seq))
}

func (s *Server) interrupt(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.Interrupt(r.PathValue("id")))
}

func (s *Server) setPermissionMode(w http.ResponseWriter, r *http.Request) {
	var req permissionModeRequest
	if !readJSON(w, r, &req) {
		return
	}
	outcome, err := s.svc.SetPermissionMode(r.PathValue("id"), req.Mode)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, &modeOutcomeView{Outcome: outcome.Outcome, Message: outcome.Message})
}

func (s *Server) models(w http.ResponseWriter, r *http.Request) {
	list, err := s.svc.Models(r.PathValue("id"), r.URL.Query().Get("harness"))
	if err != nil {
		writeError(w, r, err)
		return
	}
	view := &modelsView{
		Version: list.Version,
		Models:  make([]*modelOptionView, 0, len(list.Models)),
		Copy:    &copyView{Model: list.Copy.Model, Effort: list.Copy.Effort, Mode: list.Copy.Mode, NeedEffort: list.NeedEffort},
	}
	for _, m := range list.Models {
		efforts := m.Efforts
		if efforts == nil {
			efforts = []string{}
		}
		view.Models = append(view.Models, &modelOptionView{ID: m.ID, Resolved: m.Resolved, DisplayName: m.DisplayName, Description: m.Description, Efforts: efforts, DefaultEffort: m.DefaultEffort, IsDefault: m.IsDefault})
	}
	writeJSON(w, r, http.StatusOK, view)
}

func (s *Server) setModel(w http.ResponseWriter, r *http.Request) {
	var req modelRequest
	if !readJSON(w, r, &req) {
		return
	}
	outcome, err := s.svc.SetModel(r.PathValue("id"), req.Model, req.Effort)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, &modeOutcomeView{Outcome: outcome.Outcome, Message: outcome.Message})
}

// setConversationMCPProfile changes what a stopped conversation's next
// launch asks for, and launches nothing.
func (s *Server) setConversationMCPProfile(w http.ResponseWriter, r *http.Request) {
	name, ok := readMCPProfile(w, r)
	if !ok {
		return
	}
	conv, err := s.svc.SetConversationMCPProfile(r.PathValue("id"), name)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, newConversationView(conv))
}

func (s *Server) release(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.Release(r.PathValue("id")))
}

// start launches a stopped conversation's runtime with no prompt.
func (s *Server) start(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.Start(r.PathValue("id")))
}

func (s *Server) resume(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.Resume(r.PathValue("id")))
}

// command answers an accepted command with 202: its effects arrive on the
// stream as confirmed events and state changes.
func (s *Server) command(w http.ResponseWriter, r *http.Request, err error) {
	if err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusAccepted)
}

// runtimeEnvironmentView is a runtime's launch environment: where its
// activation came from and that activation's fingerprint, the names it
// changed, and the fingerprint of the whole. never a value.
type runtimeEnvironmentView struct {
	Source      string
	Activation  string `dd:",+omitempty"`
	Changed     []string
	Fingerprint string
}

// names is a list of names for the wire, [] where there are none.
func names(list []string) []string {
	if list == nil {
		return []string{}
	}
	return list
}

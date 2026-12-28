package model

import (
	"slices"
	"strings"
	"time"
)

const (
	HarnessClaude = "claude"
	HarnessCodex  = "codex"
	HarnessPi     = "pi"

	// ModeLongLived is the only runtime mode in this slice.
	ModeLongLived = "long-lived"
)

// PermissionModes are the claude permission modes an operator may choose for
// a conversation. the bypass modes are never offered.
var PermissionModes = []string{"default", "auto", "acceptEdits", "plan"}

// PermissionModeDefault is the manual mode: every approval the checkout's
// rules do not settle reaches the operator.
const PermissionModeDefault = "default"

// runtime states a conversation records, as the service last confirmed them.
const (
	// RuntimeNone: no runtime, or one the service saw exit.
	RuntimeNone = "none"
	// RuntimeRunning: a runtime was started and has not been seen to exit.
	RuntimeRunning = "running"
	// RuntimeUnsupervised: found running at service start. the runtime was not
	// seen to exit, so execution is uncertain until the operator resumes.
	RuntimeUnsupervised = "unsupervised"
)

// Conversation is a durable identity wrapped around a native harness session.
type Conversation struct {
	ID        string
	ProjectID string
	// Name is the stored name, and may be empty: a qualifier on the work, so
	// what the conversation is called leads with its first working context
	// (Title). the service fills it only at a launch with no type or working
	// context, and on adoption.
	Name string
	// Types are what the conversation is, such as design or implementation,
	// and WorkingContexts the pieces of work it is on, each a name. both are
	// the operator's, in the order given. the service holds no type to the
	// config's list, and each name is as Names leaves it.
	Types           []string `dd:",+omitempty"`
	WorkingContexts []string `dd:",+omitempty"`
	// Label is the free-text label of a registry written before types. it is
	// only ever read: the registry turns it into the conversation's one type
	// as it loads (registry.Load), so it is never written again.
	Label    string `dd:",+omitempty"`
	Harness  string
	NativeID string // claude session id or codex thread id
	Mode     string
	Runtime  string // RuntimeNone, RuntimeRunning or RuntimeUnsupervised

	// PermissionMode, Model and Effort are what the operator requests for the
	// conversation, passed on every launch, and to codex on every prompt. a
	// new conversation copies them once from the harness's settings; after
	// that only the operator changes them. PermissionMode is empty for a
	// harness with no permission mode (codex), and Effort for a model that
	// takes no effort level. a request may still lack one: an adopted
	// conversation whose settings named no effort, or a model the harness's
	// list has since given levels. a launch refuses it until the operator
	// chooses (service.refuseIncomplete).
	PermissionMode string `dd:",+omitempty"`
	Model          string `dd:",+omitempty"`
	Effort         string `dd:",+omitempty"`
	// MCPProfile names the MCP profile every launch asks for, empty for
	// none, as in a registry written before profiles. the config holds what
	// it means, and may no longer hold the name: a launch then refuses.
	MCPProfile string `dd:"mcp_profile,+omitempty"`
	ReadSeq    int64  // reading position

	// ArchivedAt is when the operator archived the conversation; zero while
	// it is active. an archived conversation is read, renamed, removed or
	// re-activated, and nothing else (service.refuseArchived). a registry
	// written before the field reads as nothing archived.
	ArchivedAt time.Time `dd:",+omitempty"`

	// LastSeq is the newest event's seq, for replay. it is read from the event
	// log rather than stored, so appending an event never rewrites the registry.
	LastSeq int64 `dd:"-"`
}

// Title is what a conversation is called: its first working context, with
// its name after it when it has one; else its name, else its types in words,
// else its harness. this is the one place the rule lives; the page and the
// service's own messages read it. the service never makes a conversation
// with no name, context or type, but an older build keeps an empty name and
// drops the lists at its next write.
func (c Conversation) Title() string {
	switch {
	case len(c.WorkingContexts) > 0 && c.Name != "":
		return c.WorkingContexts[0] + " · " + c.Name
	case len(c.WorkingContexts) > 0:
		return c.WorkingContexts[0]
	case c.Name != "":
		return c.Name
	case len(c.Types) > 0:
		return strings.Join(c.Types, " · ")
	default:
		return SessionName(c.Harness)
	}
}

// SessionName is what a harness's session is called when nothing else says:
// "claude session".
func SessionName(harness string) string {
	return harness + " session"
}

// Names is a conversation's types or working contexts as the operator gave
// them: each name trimmed, an empty one dropped and one given twice kept
// once, in the order given. none is nil, so the registry leaves it out.
func Names(given []string) []string {
	var names []string
	for _, name := range given {
		name = strings.TrimSpace(name)
		if name != "" && !slices.Contains(names, name) {
			names = append(names, name)
		}
	}
	return names
}

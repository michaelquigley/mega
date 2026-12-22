package claude

import (
	"fmt"
	"maps"
	"slices"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/model"
)

// maxTitle bounds a tool-use summary line, in bytes.
const maxTitle = 200

// sdkMessage is the subset of an agent sdk message (and of a stored session
// message, which shares the user and assistant shapes) the adapter reads.
type sdkMessage struct {
	Type              string
	Subtype           string
	UUID              string
	SessionID         string
	ParentToolUseID   string `dd:",+nullable"`
	Message           *sdkContent
	Model             string
	ClaudeCodeVersion string
	PermissionMode    string `dd:"permissionMode"`
	Cwd               string
	IsError           bool
	Event             map[string]any `dd:",+opaque,+nullable"`

	// Error is set on an assistant message claude made itself to report an
	// api error, such as "authentication_failed". IsAPIErrorMessage is the
	// transcript's own flag on a message written by no model. the live stream
	// delivers Error; the history reader drops both, and the shim's messages
	// command reads them back from the transcript, leaving them out when it
	// cannot.
	Error             string `dd:",+nullable"`
	IsAPIErrorMessage *bool  `dd:"isApiErrorMessage,+nullable"`

	// IsMeta marks a user message claude added itself, such as a subagent's
	// hand-back, which the history reader synthesizes and the live stream
	// never delivers. the reader spells it is_meta; isMeta is the transcript's
	// own spelling. IsQueuedCommand alone is a prompt typed ahead.
	IsMeta          bool           `dd:"is_meta,+nullable"`
	IsMetaCamel     bool           `dd:"isMeta,+nullable"`
	IsQueuedCommand bool           `dd:"isQueuedCommand,+nullable"`
	Origin          map[string]any `dd:",+opaque,+nullable"`

	// IsReplay marks a user message the CLI echoes rather than one sent as a
	// prompt, such as a local command's output after a model switch. it is
	// never an operator's prompt only while the shim leaves the sdk's
	// replayUserMessages off; with it on, every prompt comes back marked too.
	IsReplay bool `dd:"isReplay,+nullable"`

	// IsCompletedLocalCommand is the sdk's own mark, in history it reads back,
	// on claude's record of a local slash command and on its output: the
	// records after a local command caveat, which the reader tells apart from
	// prompts by the transcript's fields before it drops them (agent sdk
	// 0.3.318, capability report, 2026-11-19).
	IsCompletedLocalCommand bool `dd:"isCompletedLocalCommand,+nullable"`
}

type sdkContent struct {
	Content any `dd:",+opaque,+nullable"`
	// Model is the model that wrote an assistant message: "<synthetic>" for
	// one claude code wrote itself rather than a model.
	Model string `dd:",+nullable"`
}

// syntheticModel is the model claude code names on an assistant message it
// wrote itself rather than a model, in the transcript and through the
// history reader (capability report, 2026-11-15).
const syntheticModel = "<synthetic>"

// bookkeeping reports whether an assistant message is claude code's own
// bookkeeping rather than speech: written by no model, and known from its
// transcript not to be an api error. after an interrupted turn, claude
// writes "No response requested." to its transcript this way, when the next
// prompt reaches a resumed run; the live stream never delivers it, so only
// an import meets it. an api error is also written by no model; it carries
// its error, live and read back, and stays a reply. a message written by no
// model whose transcript flag is unknown stays a reply too: shown, never
// hidden.
func (msg *sdkMessage) bookkeeping() bool {
	return msg.Type == "assistant" && msg.Message != nil && msg.Message.Model == syntheticModel &&
		msg.Error == "" && msg.IsAPIErrorMessage != nil && !*msg.IsAPIErrorMessage
}

// interruptionTexts are the whole text of the user record claude code writes
// when a turn is interrupted: at a tool, with its approval pending or its
// command running, and with no tool use. the record carries no flag and no
// origin, so only its text tells it apart; the live stream delivers it
// before the turn's result, and the history reader gives it back (claude
// code 2.1.331, capability report, 2026-11-30).
var interruptionTexts = []string{"[Request interrupted by user for tool use]", "[Request interrupted by user]"}

// interruption reports whether a user message is claude's interruption
// record: its whole content one text block that is exactly one of those
// texts. a typed prompt is stored as a string, never as that block, and a
// prompt that holds the text among other words is a prompt.
func (msg *sdkMessage) interruption() bool {
	if msg.Type != "user" || msg.Message == nil {
		return false
	}
	list, ok := msg.Message.Content.([]any)
	if !ok || len(list) != 1 {
		return false
	}
	block, _ := list[0].(map[string]any)
	if block["type"] != "text" {
		return false
	}
	text, _ := block["text"].(string)
	return slices.Contains(interruptionTexts, text)
}

type sdkBlock struct {
	Type      string
	Text      string
	ID        string
	Name      string
	Input     any `dd:",+opaque,+nullable"`
	ToolUseID string
	Content   any `dd:",+opaque,+nullable"`
	IsError   bool
}

type streamEvent struct {
	Type  string
	Delta struct {
		Type string
		Text string
	}
}

func bindMessage(raw map[string]any) (*sdkMessage, error) {
	msg := &sdkMessage{}
	from := raw
	if _, words := raw["message"].(string); words {
		// a notice whose message is words, not content, such as
		// system/permission_denied's rejection text: there is no content to
		// read, and the whole notice stays in Raw.
		from = maps.Clone(raw)
		delete(from, "message")
	}
	if err := dd.Bind(msg, from); err != nil {
		return nil, fmt.Errorf("reading sdk message: %w", err)
	}
	return msg, nil
}

// mapMessage turns one sdk message into the events to record. live stream and
// stored history share it, so a message seen live and later imported yields
// events with the same NativeID.
func mapMessage(raw map[string]any) ([]*model.Event, error) {
	return mapSessionMessage(raw, userBlock)
}

func mapSessionMessage(raw map[string]any, mapUser func(*sdkBlock) *model.Event) ([]*model.Event, error) {
	msg, err := bindMessage(raw)
	if err != nil {
		return nil, err
	}
	switch {
	case msg.ParentToolUseID == "" && msg.bookkeeping():
		// not speech: kept under the native toggle with its identity, as a
		// meta user message is, so it is never output and never attention.
		return []*model.Event{{Kind: model.EventNative, Text: "assistant/synthetic", NativeID: msg.UUID, Raw: raw}}, nil
	case msg.Type == "assistant" && msg.ParentToolUseID == "":
		return mapBlocks(msg, raw, assistantBlock)
	case msg.Type == "user" && msg.ParentToolUseID == "" && (msg.IsMeta || msg.IsMetaCamel):
		// not the operator's: claude's own meta message, such as a subagent's
		// hand-back. kept under the native toggle with its identity, so an
		// import stays idempotent.
		return []*model.Event{{Kind: model.EventNative, Text: metaText(msg.Origin), NativeID: msg.UUID, Raw: raw}}, nil
	case msg.Type == "user" && msg.ParentToolUseID == "" && msg.IsReplay:
		// an echo, never a prompt: as a user event it would open a turn that
		// no result ever ends.
		return []*model.Event{{Kind: model.EventNative, Text: "user/replay", NativeID: msg.UUID, Raw: raw}}, nil
	case msg.ParentToolUseID == "" && msg.interruption():
		// claude's record of an interrupted turn, live and imported: as a user
		// event, an import would show it as something the operator typed.
		return []*model.Event{{Kind: model.EventNative, Text: "user/interrupted", NativeID: msg.UUID, Raw: raw}}, nil
	case msg.Type == "user" && msg.ParentToolUseID == "" && msg.IsCompletedLocalCommand:
		// claude's own record of a local slash command, such as the /model a
		// model switch runs, or its output, as the sdk marks it in history:
		// written to the transcript, never sent live, and no prompt the model
		// saw. as a user event, a resume would import it as a prompt from
		// outside mega. a message's text alone never decides it.
		return []*model.Event{{Kind: model.EventNative, Text: "user/local-command", NativeID: msg.UUID, Raw: raw}}, nil
	case msg.Type == "user" && msg.ParentToolUseID == "":
		if text, ok := msg.Message.text(); ok {
			return []*model.Event{{Kind: model.EventUser, Text: text, NativeID: msg.UUID, Raw: raw}}, nil
		}
		return mapBlocks(msg, raw, mapUser)
	case msg.Type == "result":
		status, text := model.TurnSuccess, msg.Subtype
		if msg.IsError || msg.Subtype != "success" {
			// a failure says why in its text, or nothing where claude gave no
			// reason: never its subtype, which the status already says.
			status, text = model.TurnError, failureReason(raw)
		}
		return []*model.Event{{Kind: model.EventTurnEnd, Status: status, Text: text, NativeID: msg.UUID, Raw: raw}}, nil
	default:
		return []*model.Event{nativeEvent(msg, raw)}, nil
	}
}

// failureReason is why a failed turn failed, in claude's words: the error
// text in result for an api failure, which claude reports with subtype
// success and is_error set, or the errors list of an error subtype, one to a
// line. empty when claude gave none.
func failureReason(raw map[string]any) string {
	if raw["subtype"] == "success" {
		text, _ := raw["result"].(string)
		return strings.TrimSpace(text)
	}
	list, _ := raw["errors"].([]any)
	var reasons []string
	for _, item := range list {
		if text, _ := item.(string); strings.TrimSpace(text) != "" {
			reasons = append(reasons, strings.TrimSpace(text))
		}
	}
	return strings.Join(reasons, "\n")
}

// metaText names a meta user message from its origin: "meta: hand-back from
// web-fetch" for a subagent's hand-back, "meta: <kind> from <name>" or
// "meta: <kind>" otherwise, and "user/meta" when there is no origin.
func metaText(origin map[string]any) string {
	kind, _ := origin["kind"].(string)
	if kind == "" {
		return "user/meta"
	}
	if handback, _ := origin["handback"].(bool); handback {
		kind = "hand-back"
	}
	if name, _ := origin["name"].(string); name != "" {
		return fmt.Sprintf("meta: %s from %s", kind, name)
	}
	return "meta: " + kind
}

func nativeEvent(msg *sdkMessage, raw map[string]any) *model.Event {
	text := msg.Type
	if msg.Subtype != "" {
		text += "/" + msg.Subtype
	}
	return &model.Event{Kind: model.EventNative, Text: text, NativeID: msg.UUID, Raw: raw}
}

// mapBlocks makes one event per content block. the sdk streams one block per
// message, so NativeID is the message uuid; any further block gets a suffix.
func mapBlocks(msg *sdkMessage, raw map[string]any, mapBlock func(*sdkBlock) *model.Event) ([]*model.Event, error) {
	blocks, err := msg.Message.blocks()
	if err != nil {
		return nil, err
	}
	var evs []*model.Event
	for i, block := range blocks {
		ev := mapBlock(block)
		ev.NativeID = msg.UUID
		if i > 0 {
			ev.NativeID = fmt.Sprintf("%s/%d", msg.UUID, i)
		}
		ev.Raw = raw
		evs = append(evs, ev)
	}
	if len(evs) == 0 {
		evs = append(evs, nativeEvent(msg, raw))
	}
	return evs, nil
}

func assistantBlock(block *sdkBlock) *model.Event {
	switch block.Type {
	case "text":
		return &model.Event{Kind: model.EventAssistant, Text: block.Text}
	case "tool_use":
		return &model.Event{Kind: model.EventToolUse, Tool: block.Name, ToolUseID: block.ID, Text: title(strings.TrimSpace(block.Name + " " + summarize(block.Input)))}
	default:
		return &model.Event{Kind: model.EventNative, Text: "assistant/" + block.Type}
	}
}

func historyUserBlock(block *sdkBlock) *model.Event {
	if block.Type == "text" {
		return &model.Event{Kind: model.EventUser, Text: block.Text}
	}
	return userBlock(block)
}

func userBlock(block *sdkBlock) *model.Event {
	if block.Type != "tool_result" {
		return &model.Event{Kind: model.EventNative, Text: "user/" + block.Type + " " + block.Text}
	}
	ev := &model.Event{Kind: model.EventToolResult, ToolUseID: block.ToolUseID, Text: resultText(block.Content)}
	if block.IsError {
		ev.Status = model.TurnError
	}
	return ev
}

// text returns the content when it is a plain string, which is how a typed
// prompt is stored.
func (c *sdkContent) text() (string, bool) {
	if c == nil {
		return "", false
	}
	s, ok := c.Content.(string)
	return s, ok
}

func (c *sdkContent) blocks() ([]*sdkBlock, error) {
	if c == nil {
		return nil, nil
	}
	list, _ := c.Content.([]any)
	var blocks []*sdkBlock
	for _, item := range list {
		data, ok := item.(map[string]any)
		if !ok {
			continue
		}
		block := &sdkBlock{}
		if err := dd.Bind(block, data); err != nil {
			return nil, fmt.Errorf("reading content block: %w", err)
		}
		blocks = append(blocks, block)
	}
	return blocks, nil
}

// delta returns the streamed text in a partial message, if it carries any.
func delta(msg *sdkMessage) string {
	if msg.Type != "stream_event" || msg.ParentToolUseID != "" || msg.Event == nil {
		return ""
	}
	ev := &streamEvent{}
	if err := dd.Bind(ev, msg.Event); err != nil {
		return ""
	}
	if ev.Type != "content_block_delta" || ev.Delta.Type != "text_delta" {
		return ""
	}
	return ev.Delta.Text
}

func resultText(content any) string {
	switch v := content.(type) {
	case string:
		return v
	case []any:
		var parts []string
		for _, item := range v {
			if block, ok := item.(map[string]any); ok {
				if text, ok := block["text"].(string); ok {
					parts = append(parts, text)
				}
			}
		}
		return strings.Join(parts, "\n")
	default:
		return ""
	}
}

// summaryKeys are the tool input fields that say most about a call, in order.
var summaryKeys = []string{"command", "file_path", "path", "pattern", "url", "query", "description"}

// summarize names a tool call by its most telling input, falling back to the
// sorted scalar fields. the full input stays in Raw.
func summarize(input any) string {
	fields, ok := input.(map[string]any)
	if !ok {
		return ""
	}
	for _, key := range summaryKeys {
		if value, ok := fields[key].(string); ok && value != "" {
			return value
		}
	}
	keys := make([]string, 0, len(fields))
	for key := range fields {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	var parts []string
	for _, key := range keys {
		switch value := fields[key].(type) {
		case string, float64, bool:
			parts = append(parts, fmt.Sprintf("%s=%v", key, value))
		}
	}
	return strings.Join(parts, " ")
}

// title bounds a tool-use summary line, which the view shows as one line and
// which is a title by design; the full call stays in Raw. message text and
// tool results are never bounded.
func title(s string) string {
	if len(s) <= maxTitle {
		return s
	}
	cut := maxTitle
	for cut > 0 && !utf8.RuneStart(s[cut]) {
		cut--
	}
	return s[:cut] + "…"
}

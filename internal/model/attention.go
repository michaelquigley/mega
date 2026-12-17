package model

import (
	"cmp"
	"slices"
	"time"
)

// attention states. attention is computed from confirmed facts every time it
// is read and never stored.
const (
	// AttentionRequest: a question or approval is pending.
	AttentionRequest = "request"
	// AttentionUnsupervised: the service restarted without seeing the runtime
	// exit, so whether it is still working is uncertain.
	AttentionUnsupervised = "unsupervised"
	// AttentionRunning: a turn is in flight.
	AttentionRunning = "running"
	// AttentionError: the last runtime ended in an error, exited during a
	// turn, or failed to launch.
	AttentionError = "error"
	// AttentionUnread: recorded agent output the operator has not read.
	AttentionUnread = "unread"
	// AttentionIdle: nothing waits on the operator.
	AttentionIdle = "idle"
)

// Attending is one conversation as NeedsYou orders it: its attention, and when
// the fact behind that happened.
type Attending struct {
	ID        string
	Attention string
	At        time.Time
}

// NeedsYou orders the conversations waiting on the operator: every one with a
// pending request, then every one with unread output, each oldest first by the
// time of the fact that put it there. the rest are left out.
func NeedsYou(all []Attending) []string {
	waiting := slices.DeleteFunc(slices.Clone(all), func(a Attending) bool {
		return a.Attention != AttentionRequest && a.Attention != AttentionUnread
	})
	slices.SortFunc(waiting, func(a, b Attending) int {
		if a.Attention != b.Attention {
			if a.Attention == AttentionRequest {
				return -1
			}
			return 1
		}
		return cmp.Or(a.At.Compare(b.At), cmp.Compare(a.ID, b.ID))
	})
	ids := make([]string, 0, len(waiting))
	for _, a := range waiting {
		ids = append(ids, a.ID)
	}
	return ids
}

package model

import (
	"testing"
	"time"
)

// the figures here are made up.

// a report's figure and status stand, with or without them; a name, length
// or reset it leaves unknown keeps what was held, as a sparse codex update
// clears nothing with a null.
func TestMergeLimit(t *testing.T) {
	reset := time.Date(2026, 12, 7, 14, 0, 0, 0, time.UTC)
	held := LimitWindow{ID: "codex/primary", Name: "Weekly", Minutes: 10080, Percent: 30, HasPercent: true, ResetsAt: reset, Status: "near the limit"}
	if got := MergeLimit(nil, held); got != held {
		t.Errorf("nothing held: %+v", got)
	}
	sparse := MergeLimit(&held, LimitWindow{ID: "codex/primary", Percent: 31, HasPercent: true})
	if want := (LimitWindow{ID: "codex/primary", Name: "Weekly", Minutes: 10080, Percent: 31, HasPercent: true, ResetsAt: reset}); sparse != want {
		t.Errorf("a sparse report: %+v, want %+v", sparse, want)
	}
	later := reset.Add(7 * 24 * time.Hour)
	bare := MergeLimit(&held, LimitWindow{ID: "codex/primary", ResetsAt: later, Status: "limit reached"})
	if bare.HasPercent || bare.Name != "Weekly" || bare.Minutes != 10080 || !bare.ResetsAt.Equal(later) || bare.Status != "limit reached" {
		t.Errorf("a report with no figure leaves none, and changes what it names: %+v", bare)
	}
}

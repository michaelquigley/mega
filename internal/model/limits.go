package model

import "time"

// LimitWindow is one window of a plan's limits, as a harness last reported
// it from whichever conversation brought it: plain data, held in memory
// while mega runs and never stored. it is not attention. the adapter says it
// in words, so the page shows it as it is and knows nothing of a harness's
// own names.
type LimitWindow struct {
	// ID is the harness's own identity for the window, which a later report
	// of it names again: opaque, for merging reports, never shown.
	ID string
	// Name is the window in words, such as "Weekly", "5-hour" or "Weekly,
	// Opus", with any limit it applies to after it; a window the adapter does
	// not know is named from the harness's own name. empty where the report
	// does not say.
	Name string
	// Minutes is the window's length, for ordering; zero where it is not
	// known.
	Minutes int64
	// Percent is how full the window is, 0 to 100, when HasPercent: a report
	// may give a window's status and reset with no figure.
	Percent    int
	HasPercent bool
	// ResetsAt is when the window resets; zero where the report does not say.
	ResetsAt time.Time
	// Status is where the window stands, in words, such as "near the limit"
	// or "limit reached"; empty when there is nothing to say.
	Status string
	// At is when the service received the report. the service sets it; an
	// adapter leaves it zero.
	At time.Time
}

// MergeLimit is held as a report of the same window changes it. the report's
// figure and status stand, with or without them, since a report says the
// window changed and where it stands now. a name, length or reset the report
// leaves unknown keeps what was held: codex's updates are sparse, and a null
// in one clears nothing.
func MergeLimit(held *LimitWindow, report LimitWindow) LimitWindow {
	if held == nil {
		return report
	}
	if report.Name == "" {
		report.Name = held.Name
	}
	if report.Minutes == 0 {
		report.Minutes = held.Minutes
	}
	if report.ResetsAt.IsZero() {
		report.ResetsAt = held.ResetsAt
	}
	return report
}

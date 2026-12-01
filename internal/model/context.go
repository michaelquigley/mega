package model

import "time"

// ContextUse is how much of the model's context window a conversation's
// session holds, as its harness last reported it: plain data, held in memory
// while mega runs and never stored. it is not attention.
type ContextUse struct {
	// Tokens is what the session holds.
	Tokens int64
	// Window is the model's context window; zero where the harness did not
	// name one.
	Window int64
	// Percent is Tokens as a share of the whole Window, rounded: Claude's own
	// figure, and worked out for Codex. it means nothing when Window is zero.
	Percent int
	// CompactAt is where Claude says it will compact the session, and
	// AutoCompact whether it will; zero and false where the harness does not
	// say, as Codex does not.
	CompactAt   int64
	AutoCompact bool
	// At is when the service received the report. the service sets it; an
	// adapter leaves it zero.
	At time.Time
}

// ShareOf is tokens as a rounded share of window, 0 when window is not
// positive.
func ShareOf(tokens, window int64) int {
	if window <= 0 {
		return 0
	}
	return int((tokens*100 + window/2) / window)
}

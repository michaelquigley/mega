package codex

import (
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// each account/rateLimits/updated is passed on window by window: the default
// limit's slots by its id, named in words by their length, with the length,
// the used percentage and the reset; another limit's with its own name after
// the window's. a window, a length or a reset left null names nothing, so
// what was known stands; a null snapshot reports nothing. nothing is
// recorded.
func TestRateLimitsAreTheWindows(t *testing.T) {
	r, sink, _ := testRuntime()
	r.feed(`{"method":"account/rateLimits/updated","params":{"rateLimits":{"limitId":"codex","limitName":null,"normalModelSlug":null,"primary":{"usedPercent":42,"windowDurationMins":10080,"resetsAt":1796745600},"secondary":{"usedPercent":7.6,"windowDurationMins":300,"resetsAt":1796659200},"credits":null,"individualLimit":null,"spendControlReached":null,"planType":null,"rateLimitReachedType":null}}}`)
	r.feed(`{"method":"account/rateLimits/updated","params":{"rateLimits":{"limitId":null,"limitName":null,"normalModelSlug":null,"primary":{"usedPercent":43,"windowDurationMins":null,"resetsAt":null},"secondary":null,"credits":null,"individualLimit":null,"spendControlReached":null,"planType":null,"rateLimitReachedType":null}}}`)
	r.feed(`{"method":"account/rateLimits/updated","params":{"rateLimits":{"limitId":"codex_fast","limitName":"Fast","normalModelSlug":null,"primary":{"usedPercent":5,"windowDurationMins":1440,"resetsAt":1796745600},"secondary":null,"credits":null,"individualLimit":null,"spendControlReached":null,"planType":null,"rateLimitReachedType":null}}}`)
	r.feed(`{"method":"account/rateLimits/updated","params":{"rateLimits":null}}`)

	resets := func(secs int64) time.Time { return time.Unix(secs, 0).UTC() }
	want := [][]model.LimitWindow{
		{
			{ID: "codex/primary", Name: "Weekly", Minutes: 10080, Percent: 42, HasPercent: true, ResetsAt: resets(1796745600)},
			{ID: "codex/secondary", Name: "5-hour", Minutes: 300, Percent: 8, HasPercent: true, ResetsAt: resets(1796659200)},
		},
		{{ID: "codex/primary", Percent: 43, HasPercent: true}},
		{{ID: "codex_fast/primary", Name: "1-day, Fast", Minutes: 1440, Percent: 5, HasPercent: true, ResetsAt: resets(1796745600)}},
	}
	if len(sink.limits) != len(want) {
		t.Fatalf("limits = %+v", sink.limits)
	}
	for i := range want {
		if len(sink.limits[i]) != len(want[i]) {
			t.Fatalf("report %d = %+v, want %+v", i, sink.limits[i], want[i])
		}
		for j := range want[i] {
			if sink.limits[i][j] != want[i][j] {
				t.Errorf("report %d window %d = %+v, want %+v", i, j, sink.limits[i][j], want[i][j])
			}
		}
	}
	if len(sink.events) != 0 {
		t.Errorf("the pushes were recorded: %v", summary(sink.events))
	}
}

func TestWindowNames(t *testing.T) {
	for mins, want := range map[int64]string{0: "", 300: "5-hour", 10080: "Weekly", 1440: "1-day", 120: "2-hour", 90: "90-minute"} {
		if got := windowName(mins); got != want {
			t.Errorf("%d minutes: %q, want %q", mins, got, want)
		}
	}
}

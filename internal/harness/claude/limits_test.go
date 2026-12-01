package claude

import (
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// a rate_limit_event's unifiedWindows are passed on in words, each keyed by
// claude's own name, with its length, the fraction of 1 made a percentage,
// its reset, and its status in words, nothing for allowed. a window or a
// status the adapter does not know is made readable from claude's own name.
// without windows, the limit the event names is passed on with its status
// and reset and no figure; an event that names neither reports nothing. the
// event is still recorded as a native event, as before.
func TestRateLimitEventIsTheWindows(t *testing.T) {
	r, sink, _ := testRuntime()
	session := r.nativeID
	r.handle([]byte(`{"type":"event","msg":{"type":"rate_limit_event","session_id":"` + session + `","uuid":"rl-1","rate_limit_info":{"status":"allowed","resetsAt":1796745600,"rateLimitType":"seven_day","overageStatus":"rejected","isUsingOverage":false,"unifiedWindows":{"seven_day":{"utilization":0.415,"resetsAt":1796745600,"status":"allowed"},"five_hour":{"utilization":0.9,"resetsAt":1796659200,"status":"allowed_warning"},"seven_day_haiku_preview":{"utilization":0.05,"resetsAt":1796745600,"status":"paused_for_review"}}}}}`))
	r.handle([]byte(`{"type":"event","msg":{"type":"rate_limit_event","session_id":"` + session + `","uuid":"rl-2","rate_limit_info":{"status":"rejected","resetsAt":1796832000,"rateLimitType":"seven_day"}}}`))
	r.handle([]byte(`{"type":"event","msg":{"type":"rate_limit_event","session_id":"` + session + `","uuid":"rl-3","rate_limit_info":{"status":"allowed"}}}`))

	resets := func(secs int64) time.Time { return time.Unix(secs, 0).UTC() }
	want := [][]model.LimitWindow{
		{
			{ID: "five_hour", Name: "5-hour", Minutes: 300, Percent: 90, HasPercent: true, ResetsAt: resets(1796659200), Status: "near the limit"},
			{ID: "seven_day", Name: "Weekly", Minutes: 10080, Percent: 42, HasPercent: true, ResetsAt: resets(1796745600)},
			{ID: "seven_day_haiku_preview", Name: "Seven day haiku preview", Minutes: 10080, Percent: 5, HasPercent: true, ResetsAt: resets(1796745600), Status: "Paused for review"},
		},
		{{ID: "seven_day", Name: "Weekly", Minutes: 10080, ResetsAt: resets(1796832000), Status: "limit reached"}},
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
	natives := 0
	for _, ev := range sink.events {
		if ev.Kind == model.EventNative {
			natives++
		}
	}
	if natives != 3 {
		t.Errorf("%d native events, want the three rate_limit_events recorded as before", natives)
	}
}

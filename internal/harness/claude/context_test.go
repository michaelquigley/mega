package claude

import (
	"testing"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// TestContextFrameIsTheContextUse: the shim's context frame is passed on as
// claude gave it, its own percentage of the whole window and where it will
// compact; one without a threshold, which the sdk's types allow, says none,
// and nothing is recorded.
func TestContextFrameIsTheContextUse(t *testing.T) {
	r, sink, _ := testRuntime()
	r.handle([]byte(`{"type":"context","totalTokens":41000,"maxTokens":200000,"percentage":21,"autoCompactThreshold":167000,"isAutoCompactEnabled":true}`))
	r.handle([]byte(`{"type":"context","totalTokens":9000,"maxTokens":1000000,"percentage":1,"isAutoCompactEnabled":false}`))

	want := []model.ContextUse{
		{Tokens: 41000, Window: 200000, Percent: 21, CompactAt: 167000, AutoCompact: true},
		{Tokens: 9000, Window: 1000000, Percent: 1},
	}
	if len(sink.contexts) != len(want) {
		t.Fatalf("contexts = %+v, want %+v", sink.contexts, want)
	}
	for i := range want {
		if sink.contexts[i] != want[i] {
			t.Errorf("context %d = %+v, want %+v", i, sink.contexts[i], want[i])
		}
	}
	if len(sink.events) != 0 {
		t.Errorf("a context frame was recorded: %+v", sink.events)
	}
}

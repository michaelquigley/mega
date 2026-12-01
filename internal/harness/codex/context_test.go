package codex

import (
	"testing"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// TestTokenUsageIsTheContextUse: each thread/tokenUsage/updated is passed on
// as the latest response's tokens against the model's window, with the share
// worked out; total, which runs across the thread, is not what the thread
// holds and is not read. a window codex leaves null is passed on as none, and
// another thread's push is left.
func TestTokenUsageIsTheContextUse(t *testing.T) {
	r, sink, _ := testRuntime()
	r.feed(`{"method":"thread/tokenUsage/updated","params":{"threadId":"thread-1","turnId":"turn-1","tokenUsage":{"total":{"totalTokens":90000,"inputTokens":88000,"cachedInputTokens":0,"cacheWriteInputTokens":0,"outputTokens":2000,"reasoningOutputTokens":0},"last":{"totalTokens":30500,"inputTokens":30000,"cachedInputTokens":12000,"cacheWriteInputTokens":0,"outputTokens":500,"reasoningOutputTokens":100},"modelContextWindow":250000}}}`)
	r.feed(`{"method":"thread/tokenUsage/updated","params":{"threadId":"thread-1","turnId":"turn-1","tokenUsage":{"total":{"totalTokens":95000,"inputTokens":0,"cachedInputTokens":0,"cacheWriteInputTokens":0,"outputTokens":0,"reasoningOutputTokens":0},"last":{"totalTokens":40000,"inputTokens":39000,"cachedInputTokens":0,"cacheWriteInputTokens":0,"outputTokens":1000,"reasoningOutputTokens":0},"modelContextWindow":null}}}`)
	r.feed(`{"method":"thread/tokenUsage/updated","params":{"threadId":"thread-2","turnId":"turn-9","tokenUsage":{"total":{"totalTokens":1,"inputTokens":1,"cachedInputTokens":0,"cacheWriteInputTokens":0,"outputTokens":0,"reasoningOutputTokens":0},"last":{"totalTokens":1,"inputTokens":1,"cachedInputTokens":0,"cacheWriteInputTokens":0,"outputTokens":0,"reasoningOutputTokens":0},"modelContextWindow":100}}}`)

	want := []model.ContextUse{
		{Tokens: 30500, Window: 250000, Percent: 12},
		{Tokens: 40000},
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
		t.Errorf("the pushes were recorded: %v", summary(sink.events))
	}
}

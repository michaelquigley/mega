package model

import "testing"

// what a conversation is called follows the rule, a step at a time.
func TestTitleIsTheNameThenTheFirstContextThenTheTypesThenTheHarness(t *testing.T) {
	cases := []struct {
		what string
		conv Conversation
		want string
	}{
		{"its name", Conversation{Name: "mine", Types: []string{"design"}, WorkingContexts: []string{"search"}, Harness: HarnessClaude}, "mine"},
		{"its first working context", Conversation{Types: []string{"design"}, WorkingContexts: []string{"search", "archive"}, Harness: HarnessClaude}, "search"},
		{"its types in words, in order", Conversation{Types: []string{"design", "planning"}, Harness: HarnessClaude}, "design · planning"},
		{"its harness, as an older build may leave it", Conversation{Harness: HarnessCodex}, "codex session"},
	}
	for _, c := range cases {
		if got := c.conv.Title(); got != c.want {
			t.Errorf("%s: %q, want %q", c.what, got, c.want)
		}
	}
}

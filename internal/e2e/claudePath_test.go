package e2e

import (
	"path/filepath"
	"testing"
)

// the probe reports the first entry and the position of the project's bin.
// compare the guard's parent literally, without cleaning away extra components.
func claudeBinInPlace(home, bin, first, at string) bool {
	if first == bin {
		return at == "1"
	}
	dir, id := filepath.Split(first)
	return at == "2" && dir == filepath.Join(home, ".claude", "rm-guard")+"/" &&
		id != "" && id != "." && id != ".."
}

func TestClaudeBinInPlace(t *testing.T) {
	const home = "/home/operator"
	const bin = "/project/bin"
	const guard = home + "/.claude/rm-guard/"
	for _, tc := range []struct {
		first, at string
		want      bool
	}{
		{bin, "1", true},
		{guard + "abc123", "2", true},
		{guard + "abc123", "3", false},
		{guard + "abc123", "0", false},
		{"/other/bin", "2", false},
		{"/other/.claude/rm-guard/abc123", "2", false},
		{guard, "2", false},
		{guard + ".", "2", false},
		{guard + "..", "2", false},
		{guard + "abc123/bin", "2", false},
		{guard + "extra/../abc123", "2", false},
	} {
		if got := claudeBinInPlace(home, bin, tc.first, tc.at); got != tc.want {
			t.Errorf("first '%s', bin at '%s', got '%t', want '%t'", tc.first, tc.at, got, tc.want)
		}
	}
}

package ranger

import (
	"errors"
	"net/http"
	"testing"
)

// what a path under a project's namespace reaches, for project p.
func TestRoute(t *testing.T) {
	for _, tc := range []struct {
		method, at, escaped string
		kind                Kind
		err                 error
	}{
		{"GET", "embed/manifest.json", "", Module, nil},
		{"GET", "embed/embed-YOiz30Wu.js", "", Module, nil},
		{"HEAD", "embed/manifest.json", "", Module, nil},
		{"GET", "api/v1/projects/p/v2/project", "", API, nil},
		{"GET", "api/v1/projects/p/v2/items/an item", "api/v1/projects/p/v2/items/an%20item", API, nil},
		{"POST", "api/v1/projects/p/v2/items/a/state", "", API, nil},
		{"PUT", "api/v1/projects/p/order/horizon", "", API, nil},
		{"PATCH", "api/v1/projects/p/v2/items/a/fields", "", API, nil},
		{"GET", "roadmap/p/images/a.png", "", File, nil},
		{"GET", "future/p/an-item/stages/one.md", "", File, nil},
		{"GET", "api/v1/projects/q/board", "", 0, ErrOtherProject},
		{"POST", "api/v1/projects/q/items", "", 0, ErrOtherProject},
		{"GET", "roadmap/q/a.png", "", 0, ErrOtherProject},
		{"GET", "future/q/a/index.md", "", 0, ErrOtherProject},
		{"GET", "api/v1/projects", "", 0, ErrNotPassed},
		{"GET", "api/v2/projects/p/board", "", 0, ErrNotPassed},
		{"GET", "", "", 0, ErrNotPassed},
		{"GET", "embed", "", 0, ErrNotPassed},
		{"GET", "index.html", "", 0, ErrNotPassed},
		{"GET", "p/p/queue", "", 0, ErrNotPassed},
		{"GET", "assets/index.js", "", 0, ErrNotPassed},
		{"GET", "future/p/../q/a/index.md", "", 0, ErrNotPassed},
		{"GET", "api/v1/projects/p/../../projects/q/board", "", 0, ErrNotPassed},
		{"GET", "api/v1/projects/p/x/board", "api/v1/projects/p%2Fx/board", 0, ErrNotPassed},
		{"POST", "embed/manifest.json", "", 0, ErrReadOnly},
		{"PUT", "roadmap/p/a.md", "", 0, ErrReadOnly},
		{"PATCH", "future/p/a/index.md", "", 0, ErrReadOnly},
	} {
		kind, err := Route(tc.method, "p", tc.at, tc.escaped)
		if kind != tc.kind || !errors.Is(err, tc.err) {
			t.Errorf("%s %q: %v %v", tc.method, tc.at, kind, err)
		}
	}
}

// a refusal of a file keeps Ranger's status, as text, and nothing downloads.
func TestFileHeadersOnARefusal(t *testing.T) {
	h := http.Header{"Content-Type": {"text/html"}, "Content-Disposition": {"inline"}}
	FileHeaders(h, "future/p/a/page.html", http.StatusNotFound)
	if h.Get("Content-Type") != "text/plain; charset=utf-8" || h.Get("Content-Disposition") != "" || h.Get("Content-Security-Policy") != "sandbox" {
		t.Errorf("%v", h)
	}
}

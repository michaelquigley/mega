package ranger

import (
	"errors"
	"mime"
	"net/http"
	"path"
	"strings"
)

// a project's Ranger is reached under one namespace, /api/projects/{id}/ranger/,
// by its owning mega locally and through central. Route says what a path
// under it may reach, and FileHeaders what a browser is told of a checkout's file.
// both are the same at a machine and at central. what Ranger does with a
// request, its operations, validation and conflicts, stays Ranger's: mega
// knows only which project a path is for, and whether it can change it.

// Kind is what a path under a project's namespace reaches.
type Kind int

const (
	// Module is the installed Ranger's own embedded module, under embed/.
	Module Kind = iota + 1
	// API is one of Ranger's operations on the project, under
	// api/v1/projects/{project}/.
	API
	// File is a file of the project's checkout, under roadmap/{project}/ or
	// future/{project}/: repository content, which never runs as a page.
	File
)

// the refusals of a path, none of which reaches Ranger. none is a 400,
// which Ranger's embedded view takes as a project of the other convention.
var (
	// ErrNotPassed is a path that reaches nothing passed to Ranger: the
	// project index, the standalone page, or a path that climbs.
	ErrNotPassed = errors.New("nothing of Ranger's is there for a project")
	// ErrOtherProject is a path that names a project other than the one it
	// is under.
	ErrOtherProject = errors.New("the path names another project than the one it is under")
	// ErrReadOnly is a change asked of the module or a checkout's file.
	ErrReadOnly = errors.New("only Ranger's operations on a project can change it")
)

// Route says what at, the path as the browser asked for it under a project's
// namespace and unescaped, reaches for the project whose local id is project,
// asked with method. escaped is the same path as it was sent: an encoded
// slash in it is refused, since Ranger would read the path otherwise. any
// project name in the path must be project's own.
func Route(method, project, at, escaped string) (Kind, error) {
	if strings.Contains(strings.ToLower(escaped), "%2f") {
		return 0, ErrNotPassed
	}
	segments := strings.Split(at, "/")
	for _, s := range segments {
		if s == "." || s == ".." {
			return 0, ErrNotPassed
		}
	}
	var kind Kind
	switch {
	case len(segments) >= 2 && segments[0] == "embed":
		kind = Module
	case len(segments) >= 4 && segments[0] == "api" && segments[1] == "v1" && segments[2] == "projects":
		if segments[3] != project {
			return 0, ErrOtherProject
		}
		kind = API
	case len(segments) >= 2 && (segments[0] == "roadmap" || segments[0] == "future"):
		if segments[1] != project {
			return 0, ErrOtherProject
		}
		kind = File
	default:
		return 0, ErrNotPassed
	}
	if method != http.MethodGet && method != http.MethodHead && kind != API {
		return 0, ErrReadOnly
	}
	return kind, nil
}

// images are the files shown in place, by their extension, with the type
// mega gives them: a browser shows these as images and nothing more.
var images = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".gif":  "image/gif",
	".webp": "image/webp",
}

// FileHeaders sets what a browser is told of a checkout's file answered with status,
// in place of what Ranger said: by its extension, never by its content.
// Markdown is text, which Ranger reads and renders. PNG, JPEG, GIF and WebP
// are images. SVG is an image where it is placed, and opened directly it is
// downloaded. Everything else, HTML included, is downloaded. nothing is
// sniffed, and nothing runs as a document under the page's origin.
func FileHeaders(h http.Header, at string, status int) {
	h.Del("Content-Disposition")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "sandbox")
	if status/100 != 2 {
		// Ranger's own refusal, which is text.
		h.Set("Content-Type", "text/plain; charset=utf-8")
		return
	}
	name := at[strings.LastIndex(at, "/")+1:]
	ext := strings.ToLower(path.Ext(name))
	switch {
	case ext == ".md" || ext == ".markdown":
		h.Set("Content-Type", "text/plain; charset=utf-8")
	case images[ext] != "":
		h.Set("Content-Type", images[ext])
	case ext == ".svg":
		h.Set("Content-Type", "image/svg+xml")
		h.Set("Content-Disposition", attachment(name))
	default:
		h.Set("Content-Type", "application/octet-stream")
		h.Set("Content-Disposition", attachment(name))
	}
}

// attachment is a download of the file name.
func attachment(name string) string {
	if d := mime.FormatMediaType("attachment", map[string]string{"filename": name}); d != "" {
		return d
	}
	return "attachment"
}

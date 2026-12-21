package central

import (
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"

	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/ranger"
)

// pass answers a read central passes on (place read): one read of the machine
// that owns what is asked for, with the arguments the route takes. its answer
// names no project or conversation, so it streams back as the machine gave
// it.
func (s *Server) pass(rt route) func(http.ResponseWriter, *http.Request, Session) {
	return func(w http.ResponseWriter, r *http.Request, _ Session) {
		owner, path, err := rt.target(r)
		if err != nil {
			refuseTarget(w, r, err)
			return
		}
		var shown func(http.Header, int)
		if rt.ranger {
			// target let it through, so it is a project's and passed.
			at := r.PathValue("path")
			_, local, _ := split(r.PathValue("id"))
			kind, _ := ranger.Route(r.Method, local, at, r.URL.EscapedPath())
			shown = func(h http.Header, status int) {
				h.Set("X-Content-Type-Options", "nosniff")
				if kind == ranger.File {
					ranger.FileHeaders(h, at, status)
				}
			}
		}
		s.forward(w, r, owner, path, rt.query(r), shown)
	}
}

// refuseTarget answers a path that names nothing a machine could have.
func refuseTarget(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, errBadSeq):
		refuse(w, r, http.StatusBadRequest, codeInvalid, err.Error())
	case errors.Is(err, ranger.ErrReadOnly):
		refuse(w, r, http.StatusMethodNotAllowed, codeInvalid, err.Error())
	case errors.Is(err, ranger.ErrNotPassed), errors.Is(err, ranger.ErrOtherProject):
		// never a 400, which Ranger's view reads as the other convention.
		refuse(w, r, http.StatusNotFound, codeNotFound, err.Error())
	default:
		refuseAsked(w, r, err)
	}
}

// query is what a route passes on of the browser's query: the arguments it
// names, or under a project's Ranger namespace, all of it.
func (rt route) query(r *http.Request) url.Values {
	if rt.ranger {
		return r.URL.Query()
	}
	return passed(r, rt.args)
}

// passed is the query a route takes from what the browser asked.
func passed(r *http.Request, arguments []string) url.Values {
	asked, query := r.URL.Query(), url.Values{}
	for _, name := range arguments {
		if asked.Has(name) {
			query.Set(name, asked.Get(name))
		}
	}
	return query
}

// forward makes one read of the machine that owns what is asked for, with the
// query given, and streams the answer back. shown, where given, sets what the
// browser is told of the answer beside its type and length, since nothing
// else of the machine's headers comes back. it asks only while the
// machine is live, and no machine but that one: whether it has such a
// conversation is the machine's to say, since its report here may be older
// than what is asked for. the read ends with the browser's.
func (s *Server) forward(w http.ResponseWriter, r *http.Request, owner, path string, query url.Values, shown func(http.Header, int)) {
	conn, err := s.environments.live(owner)
	if err != nil {
		refuseAsked(w, r, err)
		return
	}
	resp, err := get(r.Context(), conn, path, query)
	if err != nil {
		if r.Context().Err() == nil {
			dl.Warnf("environment '%s' did not answer '%s %s': %v", owner, r.Method, path, err)
			refuse(w, r, http.StatusBadGateway, codeNotLive, "the machine did not answer")
		}
		return
	}
	defer resp.Body.Close()
	w.Header().Set("Content-Type", resp.Header.Get("Content-Type"))
	if resp.ContentLength >= 0 {
		w.Header().Set("Content-Length", strconv.FormatInt(resp.ContentLength, 10))
	}
	if shown != nil {
		shown(w.Header(), resp.StatusCode)
	}
	w.WriteHeader(resp.StatusCode)
	if _, err := io.Copy(w, resp.Body); err != nil {
		// half an answer must not end as if it were whole.
		panic(http.ErrAbortHandler)
	}
}

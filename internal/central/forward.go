package central

import (
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"

	"github.com/michaelquigley/df/dl"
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
		s.forward(w, r, owner, path, rt.args...)
	}
}

// refuseTarget answers a path that names nothing a machine could have.
func refuseTarget(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, errBadSeq) {
		refuse(w, r, http.StatusBadRequest, codeInvalid, err.Error())
		return
	}
	refuseAsked(w, r, err)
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
// arguments named, and streams the answer back. it asks only while the
// machine is live, and no machine but that one: whether it has such a
// conversation is the machine's to say, since its report here may be older
// than what is asked for. the read ends with the browser's.
func (s *Server) forward(w http.ResponseWriter, r *http.Request, owner, path string, arguments ...string) {
	conn, err := s.environments.live(owner)
	if err != nil {
		refuseAsked(w, r, err)
		return
	}
	resp, err := get(r.Context(), conn, path, passed(r, arguments))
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
	w.WriteHeader(resp.StatusCode)
	if _, err := io.Copy(w, resp.Body); err != nil {
		// half an answer must not end as if it were whole.
		panic(http.ErrAbortHandler)
	}
}

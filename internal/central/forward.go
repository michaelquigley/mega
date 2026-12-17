package central

import (
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"

	"github.com/michaelquigley/df/dl"
)

// the reads of a machine a signed-in page may make through central. each is
// named here with the arguments it takes, and no other request reaches one.
// their answers name no project or conversation, so they pass through as the
// machine gave them.

func (s *Server) machineVersion(w http.ResponseWriter, r *http.Request, _ Session) {
	s.forward(w, r, r.PathValue("id"), "/api/version")
}

func (s *Server) machineFolders(w http.ResponseWriter, r *http.Request, _ Session) {
	s.forward(w, r, r.PathValue("id"), "/api/folders", "path")
}

func (s *Server) history(w http.ResponseWriter, r *http.Request, _ Session) {
	if owner, local, ok := split(r.PathValue("id")); ok {
		s.forward(w, r, owner, "/api/conversations/"+local+"/events", "since", "before", "turns", "native")
		return
	}
	refuseAsked(w, r, errNoConversation)
}

func (s *Server) invocation(w http.ResponseWriter, r *http.Request, _ Session) {
	owner, local, ok := split(r.PathValue("id"))
	if !ok {
		refuseAsked(w, r, errNoConversation)
		return
	}
	seq, err := strconv.ParseInt(r.PathValue("seq"), 10, 64)
	if err != nil {
		refuse(w, r, http.StatusBadRequest, codeInvalid, "seq must be a positive integer")
		return
	}
	s.forward(w, r, owner, "/api/conversations/"+local+"/events/"+strconv.FormatInt(seq, 10)+"/invocation")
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
	asked, query := r.URL.Query(), url.Values{}
	for _, name := range arguments {
		if asked.Has(name) {
			query.Set(name, asked.Get(name))
		}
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
	w.WriteHeader(resp.StatusCode)
	if _, err := io.Copy(w, resp.Body); err != nil {
		// half an answer must not end as if it were whole.
		panic(http.ErrAbortHandler)
	}
}

var errNoConversation = errors.New("there is no such conversation")

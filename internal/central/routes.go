package central

import (
	"errors"
	"net/http"
	"strings"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/ranger"
	"github.com/michaelquigley/mega/internal/server"
)

// place is where central's page has a route of the service's API answered.
type place int

const (
	// own: central answers it itself, for every machine at once.
	own place = iota
	// read: passed on to the one machine its id names while that machine is
	// live, and streamed back as it comes (forward.go).
	read
	// action: passed on to that machine only from the view the operator acted
	// on, decided as the first byte goes, and answered whole or not at all
	// (dispatch.go).
	action
	// local: only the machine's own page asks it.
	local
)

// route is one route of the service's API as central has it.
type route struct {
	// service is the service's pattern (server.Patterns).
	service string
	place   place
	// at is central's own pattern, where it is not the service's.
	at string
	// browser is the page's call for it, in ui/src, for the reader. none is a
	// route no page calls yet.
	browser string
	// args are the query arguments passed on. nothing else of the browser's
	// request is, but a body.
	args []string
	// ranger is a route under a project's Ranger namespace, whose path after
	// it and whole query are passed on, as ranger.Route allows.
	ranger bool
	// body makes the body asked with the machine's, and answer makes a
	// successful answer central's. nil passes either on as it is.
	body   func(owner string, raw []byte) ([]byte, error)
	answer func(owner string, raw []byte) ([]byte, error)
}

// routes is every route the service serves, each with its place here. a test
// holds it to server.Patterns, so a route added there and not here fails.
var routes = []route{
	{service: "GET /api/state", place: own, browser: "getState"},
	{service: "GET /api/version", place: own, browser: "getAbout"},
	{service: "GET /api/stream", place: own, browser: "useStream"},
	{service: "GET /api/version", place: read, at: "GET /api/environments/{id}/version", browser: "getAboutOn"},
	{service: "GET /api/folders", place: read, at: "GET /api/environments/{id}/folders", args: []string{"path"}},
	{service: "GET /api/conversations/{id}/events", place: read, browser: "getHistory", args: []string{"since", "before", "turns", "native"}},
	{service: "GET /api/conversations/{id}/events/{seq}/invocation", place: read, browser: "getInvocation"},
	{service: "GET /api/conversations/{id}/mcp", place: read, browser: "getMcp"},
	{service: "GET /api/projects/{id}/environment/approved", place: read, browser: "getApprovedVersion"},

	// the four reads that can run the checkout's activation are actions, and
	// POST at central, so a change's guards stand in front of them.
	{service: "GET /api/projects/{id}/paths", place: action, at: "POST /api/projects/{id}/paths", browser: "getPaths", args: []string{"q"}},
	{service: "GET /api/projects/{id}/models", place: action, at: "POST /api/projects/{id}/models", browser: "getModels", args: []string{"harness"}},
	{service: "GET /api/projects/{id}/discover", place: action, at: "POST /api/projects/{id}/discover", browser: "discoverSessions", args: []string{"harness"}},
	{service: "GET /api/projects/{id}/look", place: action, at: "POST /api/projects/{id}/look", browser: "getLook", args: []string{"harness", "session"}},

	{service: "PATCH /api/projects/{id}", place: action, browser: "renameProject", body: renameOnly, answer: asProject},
	{service: "DELETE /api/projects/{id}", place: action, browser: "removeProject"},
	{service: "PUT /api/projects/{id}/mcp-profile", place: action, browser: "setProjectMcpProfile", answer: asProject},
	{service: "POST /api/projects/{id}/suspend", place: action, browser: "suspendProject"},
	{service: "POST /api/projects/{id}/resume", place: action, browser: "resumeProject"},
	{service: "POST /api/projects/{id}/conversations", place: action, browser: "startConversation", answer: asConversation},
	{service: "POST /api/projects/{id}/adopt", place: action, browser: "adoptSession", answer: asConversation},
	{service: "POST /api/projects/{id}/environment/approve", place: action, browser: "approveEnvironment", answer: asProject},
	{service: "PUT /api/projects/{id}/environment/override", place: action, browser: "setEnvironmentOverride", answer: asProject},
	{service: "DELETE /api/projects/{id}/environment/override", place: action, browser: "clearEnvironmentOverride", answer: asProject},
	{service: "POST /api/projects/{id}/environment/resolve", place: action, browser: "resolveEnvironment", args: []string{"values"}},
	{service: "PATCH /api/conversations/{id}", place: action, browser: "updateConversation", answer: asConversation},
	{service: "DELETE /api/conversations/{id}", place: action, browser: "removeConversation"},
	{service: "POST /api/conversations/{id}/move", place: action, browser: "moveConversation", body: siblings},
	{service: "POST /api/conversations/{id}/archive", place: action, browser: "archiveConversation"},
	{service: "POST /api/conversations/{id}/reactivate", place: action, browser: "reactivateConversation"},
	{service: "POST /api/conversations/{id}/prompt", place: action, browser: "sendPrompt"},
	{service: "POST /api/conversations/{id}/answer", place: action, browser: "answerRequest"},
	{service: "POST /api/conversations/{id}/interrupt", place: action, browser: "interruptConversation"},
	{service: "POST /api/conversations/{id}/permission-mode", place: action, browser: "setPermissionMode"},
	{service: "POST /api/conversations/{id}/model", place: action, browser: "setModel"},
	{service: "PUT /api/conversations/{id}/mcp-profile", place: action, browser: "setConversationMcpProfile", answer: asConversation},
	{service: "POST /api/conversations/{id}/release", place: action, browser: "releaseConversation"},
	{service: "POST /api/conversations/{id}/resume", place: action, browser: "resumeConversation"},
	{service: "POST /api/conversations/{id}/start", place: action, browser: "startRuntime"},
	{service: "POST /api/conversations/{id}/read", place: action, browser: "readConversation"},

	{service: "POST /api/enrollment/reload", place: local},
	// registration goes to the machine the operator chose, which the path
	// names, and central's workspace is its own (register.go).
	{service: "POST /api/projects", place: own, at: "POST /api/environments/{id}/projects", browser: "registerOn"},
	// central's workspaces are its own (workspaces.go), and so are its stars
	// in all projects, at PUT and DELETE /api/stars/{id}, which the service
	// has no route for: its star is in PATCH /api/projects/{id}.
	{service: "POST /api/workspaces", place: own, browser: "createWorkspace"},
	{service: "PATCH /api/workspaces/{id}", place: own, browser: "renameWorkspace, showOutside"},
	{service: "DELETE /api/workspaces/{id}", place: own, browser: "deleteWorkspace"},
	{service: "PUT /api/workspaces/{id}/projects/{projectID}", place: own, browser: "joinWorkspace"},
	{service: "DELETE /api/workspaces/{id}/projects/{projectID}", place: own, browser: "leaveWorkspace"},
	{service: "PATCH /api/workspaces/{id}/projects/{projectID}", place: own, browser: "starInWorkspace"},
	// the Ranger a machine runs is started and restarted as any action is,
	// at the machine its path names; its status is on that machine's version
	// read.
	{service: "POST /api/ranger/start", place: action, at: "POST /api/environments/{id}/ranger/start", browser: "startRanger"},
	{service: "POST /api/ranger/restart", place: action, at: "POST /api/environments/{id}/ranger/restart", browser: "restartRanger"},
	// a project's Ranger, under its namespace: reads passed on and changes as
	// actions, at the machine the project's id names. ranger.Route says what
	// passes, here before anything is sent and at the machine again, and the
	// machine carries it to the Ranger it runs. Ranger's operations are
	// Ranger's: a new one needs no route here. the page's Ranger module asks
	// them through the fetch its host gives it.
	{service: "GET /api/projects/{id}/ranger/{path...}", place: read, browser: "Ranger's module", ranger: true},
	{service: "POST /api/projects/{id}/ranger/{path...}", place: action, browser: "Ranger's module", ranger: true},
	{service: "PUT /api/projects/{id}/ranger/{path...}", place: action, browser: "Ranger's module", ranger: true},
	{service: "PATCH /api/projects/{id}/ranger/{path...}", place: action, browser: "Ranger's module", ranger: true},
	// a machine's shutdown gate is armed and cancelled as any action is. the
	// shutdown itself is central's own, which waits to hear the machine stop
	// (shutdown.go).
	{service: "POST /api/shutdown/arm", place: action, at: "POST /api/environments/{id}/shutdown/arm"},
	{service: "POST /api/shutdown/cancel", place: action, at: "POST /api/environments/{id}/shutdown/cancel"},
	{service: "POST /api/shutdown", place: own, at: "POST /api/environments/{id}/shutdown"},
}

// pattern is central's pattern for a route.
func (rt route) pattern() string {
	if rt.at != "" {
		return rt.at
	}
	return rt.service
}

// errNotHere is a path that names nothing a machine could have.
var errNotHere = errors.New("there is no such project or conversation")

// target is the machine a request to a route is for, and the path to ask it
// at: the service's, with the local id in place of central's. an
// environment's own route names it; any other names a project or a
// conversation, whose id says whose it is.
func (rt route) target(r *http.Request) (owner, path string, err error) {
	_, path, _ = strings.Cut(rt.service, " ")
	if _, at, _ := strings.Cut(rt.pattern(), " "); strings.HasPrefix(at, "/api/environments/{id}/") {
		owner = r.PathValue("id")
		if !isID(owner) {
			return "", "", errNoEnvironment
		}
		return owner, path, nil
	}
	owner, local, ok := split(r.PathValue("id"))
	if !ok {
		return "", "", errNotHere
	}
	path = strings.Replace(path, "{id}", local, 1)
	if rt.ranger {
		// the path after the namespace is Ranger's, never read for another
		// route's placeholders.
		at := r.PathValue("path")
		if _, err := ranger.Route(r.Method, local, at, r.URL.EscapedPath()); err != nil {
			return "", "", err
		}
		return owner, strings.Replace(path, "{path...}", at, 1), nil
	}
	if strings.Contains(path, "{seq}") {
		seq := r.PathValue("seq")
		if strings.Trim(seq, "0123456789") != "" || seq == "" {
			return "", "", errBadSeq
		}
		path = strings.Replace(path, "{seq}", seq, 1)
	}
	return owner, path, nil
}

var errBadSeq = errors.New("seq must be a positive integer")

// renameOnly passes on a project's new name and nothing else: a machine's own
// stars stay its own, and central's are central's (/api/stars).
func renameOnly(_ string, raw []byte) ([]byte, error) {
	asked := &struct {
		Name    *string `dd:",+omitempty"`
		Starred *bool   `dd:",+omitempty"`
	}{}
	if err := dd.BindJSON(asked, raw); err != nil {
		return nil, errUnreadable
	}
	if asked.Starred != nil {
		return nil, errNoStars
	}
	return dd.UnbindJSON(&struct {
		Name *string `dd:",+omitempty"`
	}{asked.Name})
}

var (
	errUnreadable = errors.New("the request could not be read")
	errNoStars    = errors.New("a star at central is central's own, and is never sent to a machine")
	errElsewhere  = errors.New("a conversation can move only among its own project's")
)

// siblings makes the conversations a move names the machine's. they must be
// on the machine the moved one is, and the machine says whether they are its
// project's.
func siblings(owner string, raw []byte) ([]byte, error) {
	asked := &struct {
		Before string
		After  string
	}{}
	if err := dd.BindJSON(asked, raw); err != nil {
		return nil, errUnreadable
	}
	for _, id := range []*string{&asked.Before, &asked.After} {
		if *id == "" {
			continue
		}
		whose, local, ok := split(*id)
		if !ok || whose != owner {
			return nil, errElsewhere
		}
		*id = local
	}
	return dd.UnbindJSON(asked)
}

// asConversation makes a machine's conversation central's.
func asConversation(owner string, raw []byte) ([]byte, error) {
	view := &server.ConversationView{}
	if err := dd.BindJSON(view, raw); err != nil {
		return nil, err
	}
	view.ID, view.ProjectID = qualify(owner, view.ID), qualify(owner, view.ProjectID)
	return dd.UnbindJSON(view)
}

// asProject makes a machine's project central's, without the machine's star.
func asProject(owner string, raw []byte) ([]byte, error) {
	view := &server.ProjectView{}
	if err := dd.BindJSON(view, raw); err != nil {
		return nil, err
	}
	view.ID, view.Starred = qualify(owner, view.ID), false
	return dd.UnbindJSON(view)
}

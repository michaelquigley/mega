package central

import (
	"strings"

	"github.com/michaelquigley/mega/internal/server"
)

// two machines can mint the same id, so at central a project's or a
// conversation's is <environment>.<local>, both as registry.NewID makes them.
// nothing else here reads or writes that form.

func qualify(owner, local string) string { return owner + "." + local }

// split is qualify undone. ok is false for anything qualify would not make
// of two minted ids.
func split(id string) (owner, local string, ok bool) {
	owner, local, _ = strings.Cut(id, ".")
	return owner, local, isID(owner) && isID(local)
}

func isID(s string) bool {
	return s != "" && strings.Trim(s, "0123456789abcdef") == ""
}

// qualifyReport gives every id in a machine's report its owner, which is the
// machine whose connection it came on and never anything the report says.
// its workspaces, its stars and its own needs-you list are its page's and not
// central's.
func qualifyReport(owner string, report *server.StateView) {
	for _, p := range report.Projects {
		p.ID, p.Starred = qualify(owner, p.ID), false
	}
	for _, c := range report.Conversations {
		c.ID, c.ProjectID = qualify(owner, c.ID), qualify(owner, c.ProjectID)
	}
	for _, b := range report.Shutdown.Blockers {
		b.ConversationID, b.ProjectID = qualify(owner, b.ConversationID), qualify(owner, b.ProjectID)
	}
}

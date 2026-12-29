// Package model holds mega's types. it does no I/O and knows no wire or
// harness protocol.
package model

import "time"

// Project is the stable home for work: a display name and an existing checkout.
type Project struct {
	ID       string
	Name     string
	Checkout string
	// Starred is the project's star in all projects, which puts it in the
	// starred group at the top of the tree there; its star in a named
	// workspace is that workspace's (Member). a registry written before stars
	// reads as unstarred, and an unstarred project writes no field.
	Starred bool `dd:",+omitempty"`
	// EnvApproved is the operator's approval of the checkout's
	// .mega/environment.yaml: mega runs the file's activation only while its
	// content still has this fingerprint. only the fingerprint is kept, never
	// the content, which may hold a literal value; a changed file's approved
	// version is found again in the checkout's git history. a registry
	// written before approvals reads as nothing approved.
	EnvApproved *EnvApproval `dd:",+omitempty"`
	// EnvOverride is the operator's local choice for this project, over the
	// repository's file: ignore it, or run another activation. none means the
	// file decides.
	EnvOverride *EnvOverride `dd:",+omitempty"`
	// MCPProfile is the MCP profile the launch dialog suggests for a new
	// conversation here; empty follows the machine's default. it is a name
	// only, kept when the config no longer holds it, and no conversation
	// takes it but by a launch that sends it.
	MCPProfile string `dd:"mcp_profile,+omitempty"`
	// Suspended is the operator's decision to put the project away: it takes
	// no work until resumed, and its checkout may be gone meanwhile. a registry
	// written before it reads as active, and an active project writes no
	// field. a build from before it ignores the field and drops it at its next
	// write.
	Suspended bool `dd:",+omitempty"`

	// Untrusted is the claude trust notice. it is computed when read and never
	// persisted, because the operator can change it from a terminal at any time.
	Untrusted bool `dd:"-"`
	// CheckoutMissing says why the checkout cannot be worked in now, or is
	// empty when it can: it does not exist, is not a directory, or is not
	// readable. like Untrusted it is computed when read and never persisted,
	// since the directory can move or come back at any time.
	CheckoutMissing string `dd:"-"`
}

// Clone returns a copy of p that shares nothing mutable with it: the
// approval and the override are copied, so a reader of a copy can never
// change the authority's state.
func (p Project) Clone() Project {
	c := p
	if p.EnvApproved != nil {
		approved := *p.EnvApproved
		approved.Changed = append([]string(nil), p.EnvApproved.Changed...)
		c.EnvApproved = &approved
	}
	if p.EnvOverride != nil {
		override := *p.EnvOverride
		c.EnvOverride = &override
	}
	return c
}

// EnvApproval is an approved .mega/environment.yaml: the full sha256 digest
// of the approved text, when the operator approved it, and the names of the
// variables its activation changed then (NamesKnown once a resolution after
// the approval has recorded them). a later resolution that changes another
// set of names is refused until the operator approves again. Fingerprint is
// the short form an approval stored before the full digest; it is only read,
// so such an approval can be recognized and approved again.
type EnvApproval struct {
	Digest      string `dd:",+omitempty"`
	Fingerprint string `dd:",+omitempty"`
	At          time.Time
	Changed     []string `dd:",+omitempty"`
	NamesKnown  bool     `dd:",+omitempty"`
}

// EnvOverride is the operator's local override of a project's environment:
// Ignore leaves the repository's file unread and runs no activation; otherwise
// Activate is run in its place. it is the operator's own, so it needs no
// approval.
type EnvOverride struct {
	Ignore   bool   `dd:",+omitempty"`
	Activate string `dd:",+omitempty"`
}

// Package central is the application one browser signs in to, over the
// environment services that run on each development machine.
package central

import (
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/model"
)

const currentVersion = 1

// Document is everything central keeps across a restart.
type Document struct {
	Version int
	// Account is the one login, nil until 'mega central password' sets it up.
	Account  *Account
	Sessions []Session
	// Environments are the machines enrolled, in the order they joined.
	Environments []Environment
	// Workspaces are central's own named workspaces, in the order they were
	// made, whose members are projects by central's ids. a machine's own
	// workspaces are its page's and never here.
	Workspaces []model.Workspace `dd:",+omitempty"`
	// Stars are the projects starred in all projects at central, by central's
	// ids.
	Stars []string `dd:",+omitempty"`
}

// Account is the operator's login.
type Account struct {
	Username string
	Password PasswordHash
}

// Session is one browser's sign-in.
type Session struct {
	// ID tells one sign-in from another. a page holds it to notice that its
	// own sign-in was replaced; it grants nothing.
	ID string
	// Digest is the SHA-256 of the cookie's secret, which is kept nowhere.
	Digest  string
	Expires time.Time
}

// Environment is one machine's enrollment.
type Environment struct {
	// ID is minted with the token it enrolled by and never changes or comes back. Name is the
	// operator's, distinct among the environments whatever its case.
	ID   string
	Name string
	// Digest is the SHA-256 of the credential the machine holds, which is
	// kept nowhere here.
	Digest string
}

// syncDir is a variable so a test can force the failure that leaves the file
// changed.
var syncDir = durable.SyncDir

// Store is central's document on disk, and its one writer: updates are
// applied one at a time, each to what the one before it left.
type Store struct {
	path string
	// failed ends a running central at the first write that fails. it is
	// called before any other update can begin, so nothing is written over a
	// record whose contents are not known. nil outside a running central.
	failed func(error)

	mu  sync.Mutex
	doc *Document // replaced whole by an update, never changed in place
}

// Open reads the document at path. a missing file is an empty document, and
// is not created until the first update.
func Open(path string) (*Store, error) {
	// the version is left at zero for the file to set, so an emptied file is
	// refused rather than read as a central with no account.
	doc := &Document{}
	err := dd.BindYAMLFile(doc, path)
	if errors.Is(err, os.ErrNotExist) {
		return &Store{path: path, doc: &Document{Version: currentVersion}}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("reading central's record '%s': %w", path, err)
	}
	if doc.Version != currentVersion {
		return nil, fmt.Errorf("central's record '%s' has version %d, this build reads %d", path, doc.Version, currentVersion)
	}
	if err := doc.check(); err != nil {
		return nil, fmt.Errorf("central's record '%s' is damaged: %w", path, err)
	}
	return &Store{path: path, doc: doc}, nil
}

// check refuses a document no build would have written.
func (d *Document) check() error {
	if a := d.Account; a != nil {
		if a.Username == "" {
			return errors.New("the account has no username")
		}
		if err := a.Password.check(); err != nil {
			return err
		}
	}
	for i, s := range d.Sessions {
		if s.ID == "" || !isDigest(s.Digest) || s.Expires.IsZero() {
			return fmt.Errorf("browser session %d is incomplete", i+1)
		}
	}
	for i, e := range d.Environments {
		if e.ID == "" || e.Name == "" || !isDigest(e.Digest) {
			return fmt.Errorf("environment %d is incomplete", i+1)
		}
		if slices.ContainsFunc(d.Environments[:i], func(o Environment) bool { return o.ID == e.ID || strings.EqualFold(o.Name, e.Name) }) {
			return fmt.Errorf("environment %d repeats another's id or name", i+1)
		}
	}
	for i, w := range d.Workspaces {
		if _, err := model.WorkspaceName(w.Name); err != nil || w.ID == "" {
			return fmt.Errorf("workspace %d is incomplete", i+1)
		}
		if _, taken := model.NameHolder(d.Workspaces[:i], w.Name, ""); taken || slices.ContainsFunc(d.Workspaces[:i], func(o model.Workspace) bool { return o.ID == w.ID }) {
			return fmt.Errorf("workspace %d repeats another's id or name", i+1)
		}
		for _, m := range w.Members {
			if _, _, ok := split(m.ProjectID); !ok {
				return fmt.Errorf("workspace %d has a member that is no project", i+1)
			}
		}
	}
	for _, id := range d.Stars {
		if _, _, ok := split(id); !ok {
			return fmt.Errorf("a star is on no project: '%s'", id)
		}
	}
	return nil
}

func isDigest(s string) bool {
	digest, err := hex.DecodeString(s)
	return err == nil && len(digest) == 32
}

// Document is what the record holds now, to read and not to change.
func (s *Store) Document() *Document {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.doc
}

// Account is the login, or nil when none is set up.
func (s *Store) Account() *Account { return s.Document().Account }

// Update applies fn to a copy of the current document and writes the result.
// what callers read only advances once the file and the directory naming it
// are synced. an error may leave the file holding the change or not, so a
// running central ends on one.
func (s *Store) Update(fn func(*Document)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	err := s.write(fn)
	if err != nil && s.failed != nil {
		s.failed(err)
	}
	return err
}

func (s *Store) write(fn func(*Document)) error {
	next := *s.doc
	next.Sessions = slices.Clone(s.doc.Sessions)
	next.Environments = slices.Clone(s.doc.Environments)
	next.Workspaces = make([]model.Workspace, 0, len(s.doc.Workspaces))
	for _, w := range s.doc.Workspaces {
		next.Workspaces = append(next.Workspaces, w.Clone())
	}
	next.Stars = slices.Clone(s.doc.Stars)
	fn(&next)
	body, err := dd.UnbindYAML(&next)
	if err != nil {
		return fmt.Errorf("writing central's record '%s': %w", s.path, err)
	}
	if err := durable.Replace(s.path, body); err != nil {
		return fmt.Errorf("writing central's record '%s': %w", s.path, err)
	}
	if err := syncDir(filepath.Dir(s.path)); err != nil {
		return fmt.Errorf("syncing the directory of central's record '%s': %w", s.path, err)
	}
	s.doc = &next
	return nil
}

// SetAccount sets the login up, or changes it. every browser is signed out.
func (s *Store) SetAccount(username, password string) error {
	account, err := newAccount(username, password)
	if err != nil {
		return err
	}
	return s.Update(func(d *Document) {
		d.Account = account
		d.Sessions = nil
	})
}

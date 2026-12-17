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
	"time"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/durable"
)

const currentVersion = 1

// Document is everything central keeps across a restart.
type Document struct {
	Version int
	// Account is the one login, nil until 'mega central password' sets it up.
	Account  *Account
	Sessions []Session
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

// syncDir is a variable so a test can force the failure that leaves the file
// changed.
var syncDir = durable.SyncDir

// Store is central's document on disk. it is not safe for concurrent use:
// its one caller serializes access.
type Store struct {
	path string
	doc  *Document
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
		if digest, err := hex.DecodeString(s.Digest); s.ID == "" || err != nil || len(digest) != 32 || s.Expires.IsZero() {
			return fmt.Errorf("browser session %d is incomplete", i+1)
		}
	}
	return nil
}

// Account is the login, or nil when none is set up.
func (s *Store) Account() *Account { return s.doc.Account }

// Update applies fn to a copy of the current document and writes the result.
// what callers read only advances once the file and the directory naming it
// are synced. an error may leave the file holding the change or not, so
// central stops serving on one.
func (s *Store) Update(fn func(*Document)) error {
	next := *s.doc
	next.Sessions = slices.Clone(s.doc.Sessions)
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

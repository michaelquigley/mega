// Package registry persists the workspace arrangement as a plain YAML file.
package registry

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/model"
)

const currentVersion = 1

// Document is the registry's full contents.
type Document struct {
	Version       int
	Projects      []model.Project
	Conversations []model.Conversation
	// Workspaces are the named workspaces, in the order they were created.
	// All projects is not among them: its members are Projects. a registry
	// written before workspaces reads as none, and none writes no field.
	Workspaces []model.Workspace `dd:",+omitempty"`
}

// clone copies the document deeply enough that nothing in the copy is shared
// with it: a project's approval and override are pointers, so each project is
// cloned, a conversation's types and working contexts are lists, and so is
// each workspace's members.
func (d *Document) clone() *Document {
	projects := make([]model.Project, len(d.Projects))
	for i, p := range d.Projects {
		projects[i] = p.Clone()
	}
	conversations := slices.Clone(d.Conversations)
	for i := range conversations {
		c := &conversations[i]
		c.Types, c.WorkingContexts = slices.Clone(c.Types), slices.Clone(c.WorkingContexts)
	}
	var workspaces []model.Workspace
	for _, w := range d.Workspaces {
		workspaces = append(workspaces, w.Clone())
	}
	return &Document{
		Version:       d.Version,
		Projects:      projects,
		Conversations: conversations,
		Workspaces:    workspaces,
	}
}

// syncDir is a variable so a test can force the failure that leaves the file
// changed.
var syncDir = durable.SyncDir

// Registry is the on-disk authority for projects and conversations. it is not
// safe for concurrent use; the service is its only caller and serializes access.
type Registry struct {
	path string
	doc  *Document
}

// Load reads the registry at path. a missing file is an empty registry and is
// not created until the first update.
func Load(path string) (*Registry, error) {
	doc := &Document{Version: currentVersion}
	if err := dd.BindYAMLFile(doc, path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("reading registry '%s': %w", path, err)
	}
	if doc.Version != currentVersion {
		return nil, fmt.Errorf("registry '%s' has version %d, this build reads %d", path, doc.Version, currentVersion)
	}
	// the rule for a registry written before types: a conversation's label
	// is its one type, and the label is not kept, so the next write drops it.
	for i := range doc.Conversations {
		c := &doc.Conversations[i]
		if c.Label != "" {
			c.Types = model.Names(append([]string{c.Label}, c.Types...))
			c.Label = ""
		}
	}
	return &Registry{path: path, doc: doc}, nil
}

// Snapshot returns a copy of the current contents.
func (r *Registry) Snapshot() *Document {
	return r.doc.clone()
}

// Update applies fn to a copy and writes the result. the in-memory state only
// advances once the file and the directory naming it are synced, so what
// callers read is always what a restart would read. an error from fn is
// returned as it is, with nothing written. a write that fails returns its
// error and decides nothing more: after a failed directory sync the file may
// hold the change, and what follows is the caller's to decide.
func (r *Registry) Update(fn func(*Document) error) error {
	next := r.doc.clone()
	if err := fn(next); err != nil {
		return err
	}
	if err := r.replace(next); err != nil {
		return fmt.Errorf("writing registry '%s': %w", r.path, err)
	}
	if err := syncDir(filepath.Dir(r.path)); err != nil {
		return fmt.Errorf("syncing the directory of registry '%s': %w", r.path, err)
	}
	r.doc = next
	return nil
}

// replace writes doc to a synced temporary file and renames it over the
// registry. the caller syncs the directory.
func (r *Registry) replace(doc *Document) error {
	body, err := dd.UnbindYAML(doc)
	if err != nil {
		return err
	}
	dir := filepath.Dir(r.path)
	if err := durable.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(dir, filepath.Base(r.path)+".tmp-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(body); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), r.path)
}

// NewID mints an identifier that is safe to use as a directory name.
func NewID() string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		panic(fmt.Errorf("reading random bytes: %w", err))
	}
	return hex.EncodeToString(b)
}

// NewUUID mints a version 4 uuid, for identities a harness records, such as
// the message identity of a prompt.
func NewUUID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(fmt.Errorf("reading random bytes: %w", err))
	}
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

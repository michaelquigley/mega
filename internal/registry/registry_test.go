package registry

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/model"
)

func TestMissingFileIsEmptyAndNotCreated(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sub", "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if doc := reg.Snapshot(); len(doc.Projects) != 0 || len(doc.Conversations) != 0 {
		t.Fatalf("expected empty, got %+v", doc)
	}
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("load created the file: %v", err)
	}
}

func TestRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sub", "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	project := model.Project{ID: "p1", Name: "fixture", Checkout: "/tmp/fixture"}
	conversation := model.Conversation{
		ID: "c1", ProjectID: "p1", Name: "planning", Types: []string{"planning"}, WorkingContexts: []string{"search", "archive"}, Harness: model.HarnessClaude,
		NativeID: "native-1", Mode: model.ModeLongLived, Runtime: model.RuntimeRunning, ReadSeq: 3,
	}
	err = reg.Update(func(d *Document) error {
		d.Projects = append(d.Projects, project)
		d.Conversations = append(d.Conversations, conversation)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	again, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	doc := again.Snapshot()
	if len(doc.Projects) != 1 || !reflect.DeepEqual(doc.Projects[0], project) {
		t.Errorf("projects = %+v", doc.Projects)
	}
	if len(doc.Conversations) != 1 || !reflect.DeepEqual(doc.Conversations[0], conversation) {
		t.Errorf("conversations = %+v", doc.Conversations)
	}
}

func TestAnOlderRegistryDropsItsUnreadMarkerOnTheNextWrite(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	old := []byte("version: 1\nconversations:\n  - id: c1\n    read_seq: 3\n    output_seq: 7\n")
	if err := os.WriteFile(path, old, 0600); err != nil {
		t.Fatal(err)
	}
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	doc := reg.Snapshot()
	if doc.Version != 1 || len(doc.Conversations) != 1 || doc.Conversations[0].ReadSeq != 3 {
		t.Fatalf("loaded registry = %+v", doc)
	}
	if err := reg.Update(func(doc *Document) error {
		doc.Conversations[0].Name = "renamed"
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), "output_seq") {
		t.Errorf("the old unread marker survived the write: %s", body)
	}
}

func TestLastSeqIsNotPersisted(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	err = reg.Update(func(d *Document) error {
		d.Conversations = append(d.Conversations, model.Conversation{ID: "c1", LastSeq: 9})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), "last_seq") {
		t.Errorf("last_seq reached the registry:\n%s", body)
	}
}

func TestComputedTrustNoticeIsNotPersisted(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	err = reg.Update(func(d *Document) error {
		d.Projects = append(d.Projects, model.Project{ID: "p1", Name: "n", Checkout: "/c", Untrusted: true})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), "untrusted") {
		t.Errorf("computed field reached the file:\n%s", body)
	}
}

func TestFailedUpdateLeavesStateAlone(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	boom := errors.New("boom")
	err = reg.Update(func(d *Document) error {
		d.Projects = append(d.Projects, model.Project{ID: "p1"})
		return boom
	})
	if !errors.Is(err, boom) {
		t.Fatalf("err = %v", err)
	}
	if len(reg.Snapshot().Projects) != 0 {
		t.Error("memory advanced past a failed update")
	}
}

func TestWriteFailureLeavesMemoryAndFileAlone(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "data")
	path := filepath.Join(dir, "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	add := func(id string) error {
		return reg.Update(func(d *Document) error {
			d.Projects = append(d.Projects, model.Project{ID: id, Name: id, Checkout: "/c"})
			return nil
		})
	}
	if err := add("p1"); err != nil {
		t.Fatal(err)
	}
	before, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}

	// a read-only directory makes the write fail.
	if err := os.Chmod(dir, 0o500); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { os.Chmod(dir, 0o700) })
	if err := add("p2"); err == nil {
		t.Skip("directory permissions are not enforced here")
	}
	if got := reg.Snapshot().Projects; len(got) != 1 {
		t.Errorf("memory advanced past a failed write: %+v", got)
	}
	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(before) != string(after) {
		t.Error("file changed on a failed write")
	}
}

func TestUpdateLeavesNoTempFiles(t *testing.T) {
	dir := t.TempDir()
	reg, err := Load(filepath.Join(dir, "registry.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	for range 3 {
		if err := reg.Update(func(*Document) error { return nil }); err != nil {
			t.Fatal(err)
		}
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 || entries[0].Name() != "registry.yaml" {
		t.Errorf("directory holds %v", entries)
	}
}

func TestSnapshotIsACopy(t *testing.T) {
	reg, err := Load(filepath.Join(t.TempDir(), "registry.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	err = reg.Update(func(d *Document) error {
		d.Projects = append(d.Projects, model.Project{ID: "p1", Name: "a"})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	reg.Snapshot().Projects[0].Name = "changed"
	if reg.Snapshot().Projects[0].Name != "a" {
		t.Error("snapshot aliases registry state")
	}
}

func TestRefusesUnknownVersion(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	if err := os.WriteFile(path, []byte("version: 99\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Load(path); err == nil {
		t.Fatal("expected an error for an unknown version")
	}
}

func TestNewIDIsDirectorySafeAndDistinct(t *testing.T) {
	a, b := NewID(), NewID()
	if a == b {
		t.Fatal("ids collided")
	}
	if strings.ContainsAny(a, "/. ") || len(a) != 16 {
		t.Errorf("id = %q", a)
	}
}

// a directory sync that fails after the rename is returned, and memory keeps
// the last confirmed document, though the file may already hold the change.
func TestAFailedDirectorySyncIsReturned(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	ioErr := errors.New("input/output error")
	syncDir = func(string) error { return ioErr }
	t.Cleanup(func() { syncDir = durable.SyncDir })

	err = reg.Update(func(d *Document) error {
		d.Projects = append(d.Projects, model.Project{ID: "p1", Name: "p1", Checkout: "/tmp/p1"})
		return nil
	})
	if !errors.Is(err, ioErr) {
		t.Fatalf("expected the sync error, got %v", err)
	}
	if doc := reg.Snapshot(); len(doc.Projects) != 0 {
		t.Fatalf("memory advanced past an unconfirmed write: %+v", doc)
	}
	onDisk, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(onDisk.Snapshot().Projects) != 1 {
		t.Fatalf("file does not hold the renamed document")
	}
}

// a snapshot shares nothing mutable with the registry: changing a copy's
// approval or override changes nothing the registry holds.
func TestASnapshotSharesNoApprovalOrOverride(t *testing.T) {
	reg, err := Load(filepath.Join(t.TempDir(), "registry.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	err = reg.Update(func(doc *Document) error {
		doc.Projects = append(doc.Projects, model.Project{
			ID: "p", Name: "p", Checkout: "/tmp/p",
			EnvApproved: &model.EnvApproval{Fingerprint: "sha256:aaaa"},
			EnvOverride: &model.EnvOverride{Activate: "devprj"},
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	copied := reg.Snapshot()
	copied.Projects[0].EnvApproved.Fingerprint = "sha256:bbbb"
	copied.Projects[0].EnvOverride.Activate = "something else"
	held := reg.Snapshot().Projects[0]
	if held.EnvApproved.Fingerprint != "sha256:aaaa" || held.EnvOverride.Activate != "devprj" {
		t.Errorf("changing a snapshot changed the registry: %+v %+v", held.EnvApproved, held.EnvOverride)
	}
}

// a registry written before conversations could be archived reads as nothing
// archived: the stated rule for older registries, with no conversion.
func TestARegistryWithoutArchivedAtReadsAsNothingArchived(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	old := []byte("version: 1\nconversations:\n  - id: c1\n    name: kept\n    runtime: none\n")
	if err := os.WriteFile(path, old, 0600); err != nil {
		t.Fatal(err)
	}
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if doc := reg.Snapshot(); len(doc.Conversations) != 1 || !doc.Conversations[0].ArchivedAt.IsZero() {
		t.Fatalf("loaded registry = %+v", doc)
	}
	if err := reg.Update(func(doc *Document) error {
		doc.Conversations[0].Name = "renamed"
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), "archived_at") {
		t.Errorf("an active conversation was written with archived_at: %s", body)
	}
}

// the rule for a registry written before types: a conversation's label is
// read as its one type, and the next write leaves the label out.
func TestAnOlderRegistrysLabelIsItsOneType(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	old := []byte("version: 1\nconversations:\n  - id: c1\n    label: planning\n  - id: c2\n    label: \"\"\n")
	if err := os.WriteFile(path, old, 0600); err != nil {
		t.Fatal(err)
	}
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	doc := reg.Snapshot()
	if len(doc.Conversations) != 2 || !reflect.DeepEqual(doc.Conversations[0].Types, []string{"planning"}) || doc.Conversations[0].Label != "" {
		t.Fatalf("the labelled conversation = %+v", doc.Conversations)
	}
	if c := doc.Conversations[1]; c.Types != nil || c.WorkingContexts != nil {
		t.Errorf("a conversation with neither list holds %q and %q", c.Types, c.WorkingContexts)
	}
	if err := reg.Update(func(doc *Document) error {
		doc.Conversations[0].Name = "renamed"
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), "label") || strings.Count(string(body), "types:") != 1 || strings.Contains(string(body), "working_contexts") {
		t.Errorf("the write: %s", body)
	}
	again, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := again.Snapshot().Conversations[0].Types; !reflect.DeepEqual(got, []string{"planning"}) {
		t.Errorf("after the write: %q", got)
	}
}

// a snapshot shares no workspace list or member list with the registry:
// changing a copy's members, stars or workspaces changes nothing it holds.
func TestASnapshotSharesNoWorkspaceOrMembers(t *testing.T) {
	reg, err := Load(filepath.Join(t.TempDir(), "registry.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	err = reg.Update(func(doc *Document) error {
		doc.Workspaces = append(doc.Workspaces, model.Workspace{ID: "w", Name: "music", ShowOutside: true, Members: []model.Member{{ProjectID: "p", Starred: true}}})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	copied := reg.Snapshot()
	copied.Workspaces[0].Members[0].Starred = false
	copied.Workspaces[0].Members = append(copied.Workspaces[0].Members, model.Member{ProjectID: "q"})
	copied.Workspaces[0].Name = "hq"
	copied.Workspaces = append(copied.Workspaces, model.Workspace{ID: "x"})
	held := reg.Snapshot().Workspaces
	if len(held) != 1 || held[0].Name != "music" || len(held[0].Members) != 1 || !held[0].Members[0].Starred {
		t.Errorf("changing a snapshot changed the registry: %+v", held)
	}
}

// named workspaces survive a restart, an empty one and a populated one alike:
// an empty one writes no members, a member unstarred there writes no star,
// and a workspace that counts nothing outside it keeps saying so. a registry
// with none writes no field.
func TestWorkspacesRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := reg.Update(func(d *Document) error { return nil }); err != nil {
		t.Fatal(err)
	}
	if data, _ := os.ReadFile(path); strings.Contains(string(data), "workspaces") {
		t.Errorf("a registry with no workspaces wrote the field:\n%s", data)
	}
	workspaces := []model.Workspace{
		{ID: "w1", Name: "blank", ShowOutside: true},
		{ID: "w2", Name: "music", Members: []model.Member{{ProjectID: "p1", Starred: true}, {ProjectID: "p2"}}},
	}
	err = reg.Update(func(d *Document) error {
		d.Projects = append(d.Projects, model.Project{ID: "p1", Name: "one", Checkout: "/tmp/one", Starred: false}, model.Project{ID: "p2", Name: "two", Checkout: "/tmp/two", Starred: true})
		d.Workspaces = workspaces
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(path)
	if strings.Count(string(data), "members:") != 1 || strings.Count(string(data), "starred: true") != 2 || !strings.Contains(string(data), "\nversion: 1\n") {
		t.Errorf("the registry as written:\n%s", data)
	}
	again, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	doc := again.Snapshot()
	if !reflect.DeepEqual(doc.Workspaces, workspaces) {
		t.Errorf("workspaces = %+v", doc.Workspaces)
	}
	if doc.Projects[0].Starred || !doc.Projects[1].Starred {
		t.Errorf("the stars of all projects moved: %+v", doc.Projects)
	}
}

// project tags are retired with no conversion: a registry that still holds
// them reads with its stars and conversations as they were, the tags are
// ignored, and the next ordinary write leaves them out, at version 1.
func TestRetiredTagsAreDroppedAtTheNextWrite(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	old := "version: 1\nprojects:\n  - id: p1\n    name: music\n    checkout: /tmp/music\n    starred: true\n    tags:\n      - music\n      - hq\n  - id: p2\n    name: plain\n    checkout: /tmp/plain\n    tags: [hq]\nconversations:\n  - id: c1\n    project_id: p1\n    name: kept\n    runtime: none\n    read_seq: 4\n"
	if err := os.WriteFile(path, []byte(old), 0o600); err != nil {
		t.Fatal(err)
	}
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	doc := reg.Snapshot()
	if len(doc.Projects) != 2 || !doc.Projects[0].Starred || doc.Projects[1].Starred || len(doc.Workspaces) != 0 {
		t.Fatalf("projects and workspaces as read: %+v %+v", doc.Projects, doc.Workspaces)
	}
	if len(doc.Conversations) != 1 || doc.Conversations[0].ID != "c1" || doc.Conversations[0].ReadSeq != 4 {
		t.Fatalf("conversations as read: %+v", doc.Conversations)
	}
	if data, _ := os.ReadFile(path); string(data) != old {
		t.Error("reading the registry rewrote it")
	}
	if err := reg.Update(func(d *Document) error {
		d.Projects[1].Name = "renamed"
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(path)
	if strings.Contains(string(data), "tags") || !strings.Contains(string(data), "starred: true") || !strings.Contains(string(data), "read_seq: 4") || !strings.Contains(string(data), "\nversion: 1\n") {
		t.Errorf("the next write:\n%s", data)
	}
}

// a registry written before MCP profiles reads as none chosen, and a write
// that chooses none adds nothing. a name chosen is kept, whatever it names,
// through a load and another write.
func TestMCPProfileNames(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	old := []byte("version: 1\nprojects:\n  - id: p1\n  - id: p2\n    mcp_profile: \"\"\nconversations:\n  - id: c1\n  - id: c2\n    mcp_profile: Removed\n")
	if err := os.WriteFile(path, old, 0600); err != nil {
		t.Fatal(err)
	}
	reg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	held := func(want string) {
		t.Helper()
		doc := reg.Snapshot()
		if got := fmt.Sprintf("%q %q %q %q", doc.Projects[0].MCPProfile, doc.Projects[1].MCPProfile, doc.Conversations[0].MCPProfile, doc.Conversations[1].MCPProfile); got != want {
			t.Errorf("held %s, want %s", got, want)
		}
	}
	held(`"" "" "" "Removed"`)
	for _, change := range []func(*Document) error{
		func(d *Document) error { d.Projects[0].Name = "renamed"; return nil },
		func(d *Document) error { d.Projects[1].MCPProfile = "Studio"; return nil },
	} {
		if err := reg.Update(change); err != nil {
			t.Fatal(err)
		}
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(string(body), "mcp_profile:") != 2 {
		t.Errorf("the write: %s", body)
	}
	if reg, err = Load(path); err != nil {
		t.Fatal(err)
	}
	held(`"" "Studio" "" "Removed"`)
}

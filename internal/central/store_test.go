package central

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/durable"
)

const (
	testUser     = "operator"
	testPassword = "correct horse battery"
)

func testStore(t *testing.T) *Store {
	t.Helper()
	store, err := Open(filepath.Join(t.TempDir(), "central", "record.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	if err := store.SetAccount(testUser, testPassword); err != nil {
		t.Fatal(err)
	}
	return store
}

func reopen(t *testing.T, store *Store) *Store {
	t.Helper()
	again, err := Open(store.path)
	if err != nil {
		t.Fatal(err)
	}
	return again
}

func TestAnAccountIsKeptAsAHash(t *testing.T) {
	store := reopen(t, testStore(t))
	account := store.Account()
	if !account.matches(testUser, testPassword) {
		t.Error("the login does not match after a reopen")
	}
	for _, wrong := range [][2]string{{testUser, "correct horse"}, {"someone", testPassword}, {"", ""}} {
		if account.matches(wrong[0], wrong[1]) {
			t.Errorf("%q matches", wrong)
		}
	}
	body, err := os.ReadFile(store.path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), testPassword) {
		t.Error("the record holds the password")
	}
	if info, err := os.Stat(store.path); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("the record's mode is %v, %v", info.Mode(), err)
	}
	if p := account.Password; p.Memory < 19*1024 || p.Iterations < 2 || p.Lanes != 1 {
		t.Errorf("parameters: %+v", p)
	}
	first := account.Password
	if err := store.SetAccount(testUser, testPassword); err != nil {
		t.Fatal(err)
	}
	if second := store.Account().Password; second.Salt == first.Salt || second.Hash == first.Hash {
		t.Error("the same password hashed twice gave the same salt or hash")
	}
}

func TestALoginOutOfBoundsIsRefused(t *testing.T) {
	store := testStore(t)
	for _, tc := range [][2]string{
		{" ", testPassword},
		{strings.Repeat("a", maxUsername+1), testPassword},
		{"a\tb", testPassword},
		{testUser, "short"},
		{testUser, strings.Repeat("a", maxPassword+1)},
	} {
		if err := store.SetAccount(tc[0], tc[1]); err == nil {
			t.Errorf("%q was taken", tc)
		}
	}
	if !store.Account().matches(testUser, testPassword) {
		t.Error("a refused login replaced the one before it")
	}
}

func TestADamagedRecordIsRefused(t *testing.T) {
	good, err := os.ReadFile(testStore(t).path)
	if err != nil {
		t.Fatal(err)
	}
	for name, body := range map[string]string{
		"empty":                      "",
		"not yaml":                   "version: [",
		"cut short":                  string(good[:len(good)/2]),
		"another version":            strings.Replace(string(good), "version: 1", "version: 2", 1),
		"no hash":                    "version: 1\naccount:\n  username: operator\n",
		"cheap hash":                 strings.Replace(string(good), "memory: 19456", "memory: 8", 1),
		"session not a digest":       "version: 1\nsessions:\n  - id: a\n    digest: zz\n    expires: 2026-12-17T00:00:00Z\n",
		"environment with no digest": "version: 1\nenvironments:\n  - id: a\n    name: fortyfive\n",
		"workspace with no name":     "version: 1\nworkspaces:\n  - id: a\n",
		"workspace all projects":     "version: 1\nworkspaces:\n  - id: a\n    name: All Projects\n",
		"two workspaces of one name": "version: 1\nworkspaces:\n  - id: a\n    name: hq\n  - id: b\n    name: HQ\n",
		"member of no machine":       "version: 1\nworkspaces:\n  - id: a\n    name: hq\n    members:\n      - project_id: a0\n",
		"star on no machine":         "version: 1\nstars:\n  - a0\n",
		"two of one name":            fmt.Sprintf("version: 1\nenvironments:\n  - id: a\n    name: fortyfive\n    digest: %[1]s\n  - id: b\n    name: FortyFive\n    digest: %[1]s\n", digestOf("a")),
	} {
		path := filepath.Join(t.TempDir(), "record.yaml")
		if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
		if body == string(good) {
			t.Fatalf("%s: the record was not changed", name)
		}
		if _, err := Open(path); err == nil {
			t.Errorf("%s: opened", name)
		}
	}
}

// a write that fails before the rename leaves the old record on disk and in
// memory; one whose directory sync fails is returned, and memory keeps the
// last confirmed document.
func TestAnInterruptedWriteKeepsTheLastConfirmedRecord(t *testing.T) {
	store := testStore(t)
	add := func(d *Document) {
		d.Sessions = append(d.Sessions, Session{ID: "a", Digest: digestOf("a"), Expires: time.Now().Add(time.Hour)})
	}
	dir := filepath.Dir(store.path)
	// what a crash between the temporary file and the rename leaves.
	if err := os.WriteFile(filepath.Join(dir, "record.yaml.tmp-1"), []byte("version:"), 0o600); err != nil {
		t.Fatal(err)
	}
	if len(reopen(t, store).doc.Sessions) != 0 {
		t.Error("a leftover temporary file was read")
	}

	if os.Geteuid() != 0 {
		if err := os.Chmod(dir, 0o500); err != nil {
			t.Fatal(err)
		}
		if err := store.Update(add); err == nil {
			t.Error("a write into a read-only directory succeeded")
		}
		if err := os.Chmod(dir, 0o700); err != nil {
			t.Fatal(err)
		}
		if len(store.doc.Sessions) != 0 || len(reopen(t, store).doc.Sessions) != 0 {
			t.Error("a failed write changed the record")
		}
	}

	ioErr := errors.New("input/output error")
	syncDir = func(string) error { return ioErr }
	t.Cleanup(func() { syncDir = durable.SyncDir })
	if err := store.Update(add); !errors.Is(err, ioErr) {
		t.Fatalf("expected the sync error, got %v", err)
	}
	if len(store.doc.Sessions) != 0 {
		t.Error("memory advanced past an unconfirmed write")
	}
}

// a running central is ended before an update waiting behind the failed one
// can touch the record.
func TestNothingIsWrittenAfterAFailedWrite(t *testing.T) {
	store := testStore(t)
	syncDir = func(string) error { return errors.New("input/output error") }
	t.Cleanup(func() { syncDir = durable.SyncDir })
	waiting, ran, done := make(chan struct{}), make(chan struct{}), make(chan struct{})
	var early bool
	store.failed = func(error) {
		store.failed = nil
		go func() {
			defer close(done)
			close(waiting)
			_ = store.Update(func(*Document) { close(ran) })
		}()
		<-waiting
		select {
		case <-ran:
			early = true
		case <-time.After(50 * time.Millisecond):
		}
	}
	if err := store.Update(func(*Document) {}); err == nil {
		t.Fatal("the write did not fail")
	}
	<-done
	if early {
		t.Error("an update went ahead while central was being ended")
	}
}

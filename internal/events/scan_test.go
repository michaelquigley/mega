package events

import (
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// heldRead is a Range of the whole log stopped at its first event.
type heldRead struct {
	release func()
	done    chan struct{}
	evs     []*model.Event
	err     error
}

func holdRead(t *testing.T, log *Log) *heldRead {
	t.Helper()
	reached, release := make(chan struct{}), make(chan struct{})
	r := &heldRead{release: func() { close(release) }, done: make(chan struct{})}
	go func() {
		defer close(r.done)
		first := true
		r.evs, r.err = log.Range(t.Context(), 1, 0, func(*model.Event) bool {
			if first {
				first = false
				close(reached)
				<-release
			}
			return true
		})
	}()
	waitFor(t, "the read to reach its first event", reached)
	return r
}

func waitFor(t *testing.T, what string, done <-chan struct{}) {
	t.Helper()
	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatalf("timed out waiting for %s", what)
	}
}

// handles counts this process's open descriptors on path, deleted or not.
func handles(t *testing.T, path string) int {
	t.Helper()
	entries, err := os.ReadDir("/proc/self/fd")
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, entry := range entries {
		if to, err := os.Readlink("/proc/self/fd/" + entry.Name()); err == nil && (to == path || to == path+" (deleted)") {
			n++
		}
	}
	return n
}

// an append, and the questions the service asks under its own lock, go
// through while a read is under way. the read returns what was confirmed when
// it began, and the next one has the rest.
func TestAnAppendDoesNotWaitForARead(t *testing.T) {
	log := openLog(t, filepath.Join(t.TempDir(), "events.jsonl"))
	appendTexts(t, log, "a", "b")
	read := holdRead(t, log)

	appended := make(chan struct{})
	go func() {
		defer close(appended)
		if err := log.Append(&model.Event{Kind: model.EventUser, Text: "c"}); err != nil {
			t.Error(err)
		}
		if last := log.LastSeq(); last != 3 {
			t.Errorf("last = %d, want 3", last)
		}
	}()
	waitFor(t, "an append during the read", appended)

	read.release()
	waitFor(t, "the read", read.done)
	if read.err != nil || !reflect.DeepEqual(texts(read.evs), []string{"a", "b"}) {
		t.Errorf("the read returned %v, %v; want what stood when it began", texts(read.evs), read.err)
	}
	if evs, err := log.Since(0); err != nil || !reflect.DeepEqual(texts(evs), []string{"a", "b", "c"}) {
		t.Errorf("the next read = %v, %v", texts(evs), err)
	}
}

// an event whose sync fails while a read is under way is in neither that
// read nor a later one.
func TestAFailedSyncDuringAReadIsNotRead(t *testing.T) {
	log := openLog(t, filepath.Join(t.TempDir(), "events.jsonl"))
	appendTexts(t, log, "a")
	read := holdRead(t, log)
	syncFile = func(*os.File) error { return errors.New("injected sync failure") }
	t.Cleanup(func() { syncFile = (*os.File).Sync })
	if err := log.Append(&model.Event{Kind: model.EventUser, Text: "unconfirmed"}); err == nil {
		t.Fatal("a failed sync was not returned")
	}
	read.release()
	waitFor(t, "the read", read.done)
	if read.err != nil || !reflect.DeepEqual(texts(read.evs), []string{"a"}) {
		t.Errorf("the read returned %v, %v", texts(read.evs), read.err)
	}
	if evs, err := log.Since(0); err != nil || !reflect.DeepEqual(texts(evs), []string{"a"}) {
		t.Errorf("a later read = %v, %v", texts(evs), err)
	}
}

// a read under way when its log is closed and removed finishes against the
// file it began on. a closed log admits no other.
func TestAReadOutlivesItsLog(t *testing.T) {
	path := filepath.Join(t.TempDir(), "c1", "events.jsonl")
	log := openLog(t, path)
	appendTexts(t, log, "a", "b")
	read := holdRead(t, log)
	if err := log.Close(); err != nil {
		t.Fatal(err)
	}
	if err := Remove(path); err != nil {
		t.Fatal(err)
	}
	if _, err := log.Since(0); !errors.Is(err, os.ErrClosed) {
		t.Errorf("a read after close: %v, want it refused as closed", err)
	}
	read.release()
	waitFor(t, "the read", read.done)
	if read.err != nil || !reflect.DeepEqual(texts(read.evs), []string{"a", "b"}) {
		t.Errorf("the read returned %v, %v", texts(read.evs), read.err)
	}
}

// every read lets go of its handle, whether it reaches the end, stops early
// or fails.
func TestAReadClosesItsHandle(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("counts descriptors through /proc")
	}
	path := filepath.Join(t.TempDir(), "events.jsonl")
	log := openLog(t, path)
	appendTexts(t, log, "a", "b", "c")
	if _, err := log.Since(0); err != nil {
		t.Fatal(err)
	}
	if evs, err := log.Range(t.Context(), 1, 1, nil); err != nil || len(evs) != 1 {
		t.Fatalf("a bounded read = %v, %v", texts(evs), err)
	}
	if err := os.WriteFile(path, []byte("{broken\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := log.Since(0); err == nil {
		t.Fatal("a damaged line was read")
	}
	if n := handles(t, path); n != 1 {
		t.Errorf("%d handles on the log, want its own alone", n)
	}
}

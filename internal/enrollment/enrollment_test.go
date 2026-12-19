package enrollment

import (
	"context"
	"crypto/x509"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
)

// hub is a central that says what a test has it say.
type hub struct {
	*linktest.Central
	t *testing.T
}

// answer takes one connection, and answers its hello with reply. a nil reply
// closes the connection on it instead.
func (h *hub) answer(reply *link.Reply) (*link.Hello, *quic.Conn) {
	h.t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), linktest.Wait)
	defer cancel()
	conn, err := h.Accept(ctx)
	if err != nil {
		h.t.Fatal(err)
	}
	h.t.Cleanup(func() { conn.CloseWithError(0, "") })
	hello, answer, err := link.Hear(ctx, conn)
	if err != nil {
		h.t.Fatal(err)
	}
	if reply == nil {
		conn.CloseWithError(0, "")
	} else if err := answer(reply); err != nil {
		h.t.Fatal(err)
	}
	return hello, conn
}

func (h *hub) enrolled() *Enrollment {
	return &Enrollment{Version: currentVersion, Central: h.Address(), Environment: "e1", Credential: "a credential"}
}

func TestAnEnrollmentIsKeptPrivately(t *testing.T) {
	path := filepath.Join(t.TempDir(), "data", "enrollment.yaml")
	if e, err := Load(path); e != nil || err != nil {
		t.Errorf("with no file: %v, %v", e, err)
	}
	saved := &Enrollment{Version: currentVersion, Central: "mega.example:6345", Environment: "e1", Credential: "a credential"}
	if err := saved.Save(path); err != nil {
		t.Fatal(err)
	}
	if e, err := Load(path); err != nil || *e != *saved {
		t.Errorf("read back: %+v, %v", e, err)
	}
	if info, err := os.Stat(path); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("the file's mode: %v, %v", info.Mode(), err)
	}
	for name, body := range map[string]string{
		"empty":           "",
		"not yaml":        "version: [",
		"another version": "version: 2\ncentral: a:1\nenvironment: e1\ncredential: c\n",
		"no credential":   "version: 1\ncentral: a:1\nenvironment: e1\n",
		"no port":         "version: 1\ncentral: a\nenvironment: e1\ncredential: c\n",
	} {
		if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := Load(path); err == nil {
			t.Errorf("%s: read", name)
		}
	}
}

// each way an exchange can end tells the operator what became of the token.
func TestHowEnrollingEnds(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	enroll := func(reply *link.Reply) (*Enrollment, string, error) {
		t.Helper()
		type outcome struct {
			e    *Enrollment
			name string
			err  error
		}
		done := make(chan outcome, 1)
		go func() {
			e, name, err := Enroll(context.Background(), h.Address(), "a token", h.Trust.RootCAs)
			done <- outcome{e, name, err}
		}()
		if hello, _ := h.answer(reply); hello.Token != "a token" || hello.Version != link.Version || hello.Credential != "" {
			t.Errorf("the hello: %+v", hello)
		}
		got := <-done
		return got.e, got.name, got.err
	}

	e, name, err := enroll(&link.Reply{Version: link.Version, Environment: "e1", Name: "fortyfive", Credential: "c"})
	if err != nil || name != "fortyfive" || *e != (Enrollment{Version: 1, Central: h.Address(), Environment: "e1", Credential: "c"}) {
		t.Errorf("enrolled: %+v, %q, %v", e, name, err)
	}
	if _, _, err := enroll(&link.Reply{Version: link.Version, Refused: true}); !errors.Is(err, ErrTokenRefused) {
		t.Errorf("a refused token: %v", err)
	}
	if _, _, err := enroll(nil); !errors.Is(err, ErrUncertain) {
		t.Errorf("an answer that never came: %v", err)
	}
	var mismatch *link.MismatchError
	if _, _, err := enroll(&link.Reply{Version: link.Version + 1}); !errors.As(err, &mismatch) || errors.Is(err, ErrUncertain) {
		t.Errorf("a newer central: %v", err)
	}
}

// the token goes to no central but the one named, vouched for by a root this
// machine trusts.
func TestATokenIsKeptFromAStranger(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	var unknown x509.UnknownAuthorityError
	if _, _, err := Enroll(context.Background(), h.Address(), "a token", x509.NewCertPool()); !errors.As(err, &unknown) {
		t.Errorf("an unknown root: %v", err)
	}
	var hostname x509.HostnameError
	byAddress := strings.Replace(h.Address(), "localhost", "127.0.0.1", 1)
	if _, _, err := Enroll(context.Background(), byAddress, "a token", h.Trust.RootCAs); !errors.As(err, &hostname) {
		t.Errorf("a name the certificate does not carry: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if _, err := h.Accept(ctx); err == nil {
		t.Error("central saw a connection")
	}
}

// clock stands in for the waits between attempts: each is reported, and
// ends when the test lets it.
type clock struct {
	waits chan time.Duration
	tick  chan struct{}
}

func (c *clock) wait(ctx context.Context, d time.Duration) bool {
	select {
	case c.waits <- d:
	case <-ctx.Done():
		return false
	}
	select {
	case <-c.tick:
		return true
	case <-ctx.Done():
		return false
	}
}

func (c *clock) next(t *testing.T) time.Duration {
	t.Helper()
	select {
	case d := <-c.waits:
		return d
	case <-time.After(linktest.Wait):
		t.Fatal("no further attempt was put off")
		return 0
	}
}

// connector is one enrolled at h, on a clock of the test's.
func (h *hub) connector() (*Connector, *clock) {
	h.t.Helper()
	path := filepath.Join(h.t.TempDir(), "enrollment.yaml")
	if err := h.enrolled().Save(path); err != nil {
		h.t.Fatal(err)
	}
	c := NewConnector(path, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "here") }), h.Trust.RootCAs)
	k := &clock{waits: make(chan time.Duration), tick: make(chan struct{})}
	c.wait = k.wait
	h.t.Cleanup(c.Close)
	return c, k
}

func (h *hub) reload(c *Connector) {
	h.t.Helper()
	if id, err := c.Reload(); err != nil || id != "e1" {
		h.t.Fatalf("reload: %q, %v", id, err)
	}
}

var accepted = &link.Reply{Version: link.Version}

// the first attempt is at once. the waits double to eight seconds and stay
// there, and one connection starts them over. what central asks is answered
// once it has let the machine in.
func TestTheRetrySchedule(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, k := h.connector()
	h.reload(c)
	for i, want := range []time.Duration{500, 1000, 2000, 4000, 8000, 8000, 8000} {
		h.answer(nil)
		if got := k.next(t); got != want*time.Millisecond {
			t.Errorf("wait %d is %s, want %s", i+1, got, want*time.Millisecond)
		}
		k.tick <- struct{}{}
	}
	hello, conn := h.answer(accepted)
	if hello.Environment != "e1" || hello.Credential != "a credential" || hello.Token != "" {
		t.Errorf("the hello: %+v", hello)
	}
	resp, err := (&http.Client{Transport: link.Transport(conn), Timeout: linktest.Wait}).Get("http://environment/")
	if err != nil {
		t.Fatal(err)
	}
	if body, _ := io.ReadAll(resp.Body); string(body) != "here" {
		t.Errorf("over the link: %q", body)
	}
	resp.Body.Close()
	conn.CloseWithError(0, "")
	for _, want := range []time.Duration{500, 1000} {
		if got := k.next(t); got != want*time.Millisecond {
			t.Errorf("after a connection the wait is %s, want %s", got, want*time.Millisecond)
		}
		k.tick <- struct{}{}
		h.answer(nil)
	}
}

// only central's own refusal ends the attempts. a protocol it does not speak
// does not, since either side may be updated.
func TestWhatEndsTheAttempts(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, k := h.connector()
	c.protocol = link.Version + 1
	h.reload(c)
	for range 2 {
		h.answer(accepted)
		k.next(t)
		k.tick <- struct{}{}
	}
	h.answer(&link.Reply{Version: link.Version + 1, Refused: true})
	select {
	case d := <-k.waits:
		t.Errorf("another attempt was put off for %s", d)
	case <-time.After(100 * time.Millisecond):
	}
	// enrolling again, or a restart, asks once more.
	h.reload(c)
	h.answer(&link.Reply{Version: link.Version + 1})
}

// a reload drops the connection, or the attempt being waited for, and takes
// up what the file says now. one that cannot be read leaves things alone.
func TestReloading(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, k := h.connector()
	h.reload(c)
	h.answer(nil)
	k.next(t) // and the wait is never let go
	h.reload(c)
	_, first := h.answer(accepted)

	enrolled, err := os.ReadFile(c.path)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(c.path, []byte("version: 9\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Reload(); err == nil {
		t.Error("an enrollment of another version was taken")
	}
	if first.Context().Err() != nil {
		t.Error("a reload that failed dropped the connection")
	}
	if err := os.WriteFile(c.path, enrolled, 0o600); err != nil {
		t.Fatal(err)
	}
	h.reload(c)
	ended(t, "the connection before a reload", first)
	_, second := h.answer(accepted)

	if err := os.Remove(c.path); err != nil {
		t.Fatal(err)
	}
	if id, err := c.Reload(); id != "" || err != nil {
		t.Errorf("with no enrollment: %q, %v", id, err)
	}
	ended(t, "the connection of an enrollment removed", second)
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if _, err := h.Accept(ctx); err == nil {
		t.Error("a machine with no enrollment dialed central")
	}
}

func TestClosingLetsCentralKnow(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, k := h.connector()
	h.reload(c)
	_, conn := h.answer(accepted)
	c.Close()
	ended(t, "the connection", conn)
	select {
	case <-k.waits:
		t.Error("a closed connector means to try again")
	case <-time.After(50 * time.Millisecond):
	}
	// 'mega enroll' may ask while mega is stopping.
	if _, err := c.Reload(); err == nil {
		t.Error("a closed connector connected again")
	}
}

func ended(t *testing.T, what string, conn *quic.Conn) {
	t.Helper()
	select {
	case <-conn.Context().Done():
	case <-time.After(linktest.Wait):
		t.Fatalf("%s is still open", what)
	}
}

// once mega's orderly stop begins, the connection there is stays and is
// served, through the release of every runtime, and no other is made: not
// when it ends, and not on a reload. central ending it lets the stop finish.
func TestAStopKeepsTheConnectionAndMakesNoOther(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, k := h.connector()
	h.reload(c)
	_, conn := h.answer(accepted)
	serving(t, conn)
	c.StopRedial()
	serving(t, conn)
	if _, err := c.Reload(); err == nil {
		t.Error("a reload was taken up during the stop")
	}
	finished := make(chan struct{})
	go func() {
		defer close(finished)
		c.Finish(context.Background())
	}()
	select {
	case <-finished:
		t.Fatal("the stop finished while central still held the connection")
	case <-time.After(50 * time.Millisecond):
	}
	conn.CloseWithError(0, "")
	select {
	case <-finished:
	case <-time.After(linktest.Wait):
		t.Fatal("the stop went on after central ended the connection")
	}
	select {
	case d := <-k.waits:
		t.Errorf("another attempt was put off for %s", d)
	default:
	}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if _, err := h.Accept(ctx); err == nil {
		t.Error("the machine dialed central again during its stop")
	}
}

// a central that keeps the connection and never ends it holds the stop up
// only until its deadline.
func TestAnUnresponsiveCentralHoldsUpTheStopOnlyToItsDeadline(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, _ := h.connector()
	h.reload(c)
	_, conn := h.answer(accepted)
	serving(t, conn)
	c.StopRedial()
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	began := time.Now()
	c.Finish(ctx)
	if took := time.Since(began); took < 100*time.Millisecond || took > linktest.Wait {
		t.Errorf("the stop took %s", took)
	}
	ended(t, "the connection after the deadline", conn)
}

// with central out of reach there is nothing to wait for: the stop goes on at
// once, and no attempt follows.
func TestAnAbsentCentralAddsNoDelay(t *testing.T) {
	h := &hub{Central: linktest.Listen(t), t: t}
	c, k := h.connector()
	h.reload(c)
	h.answer(nil)
	k.next(t) // waiting to try again, and never let go
	c.StopRedial()
	began := time.Now()
	c.Finish(context.Background())
	if took := time.Since(began); took > time.Second {
		t.Errorf("the stop waited %s for an absent central", took)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if _, err := h.Accept(ctx); err == nil {
		t.Error("the machine dialed central again during its stop")
	}
}

// serving is the machine answering central on conn: past its greeting, so a
// stop that begins now finds a connection made.
func serving(t *testing.T, conn *quic.Conn) {
	t.Helper()
	resp, err := (&http.Client{Transport: link.Transport(conn), Timeout: linktest.Wait}).Get("http://environment/")
	if err != nil {
		t.Fatalf("over the link: %v", err)
	}
	resp.Body.Close()
}

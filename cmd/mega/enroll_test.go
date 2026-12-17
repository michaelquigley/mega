package main

import (
	"context"
	"crypto/x509"
	"encoding/pem"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/enrollment"
	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
)

// enrolling is a central that takes every token and knows every enrollment,
// reporting what each machine said to it.
func enrolling(t *testing.T) (address string, hellos <-chan *link.Hello) {
	t.Helper()
	at := linktest.Listen(t)
	centralRoots = at.Trust.RootCAs
	heard := make(chan *link.Hello, 16)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		for n := 1; ; n++ {
			conn, err := at.Accept(ctx)
			if err != nil {
				return
			}
			hello, answer, err := link.Hear(ctx, conn)
			if err != nil {
				continue
			}
			reply := &link.Reply{Version: link.Version}
			if hello.Token != "" {
				reply.Environment, reply.Name, reply.Credential = fmt.Sprintf("e%d", n), "fortyfive", fmt.Sprintf("credential %d", n)
			}
			_ = answer(reply)
			heard <- hello
		}
	}()
	t.Cleanup(func() {
		cancel()
		<-done
		centralRoots = nil
	})
	return at.Address(), heard
}

// enroll runs the command with the token on its standard input, and returns
// what it printed.
func enroll(t *testing.T, replace bool, address, token string) (string, error) {
	t.Helper()
	answerWith(t, token)
	r, w, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	stdout := os.Stdout
	os.Stdout, enrollReplace = w, replace
	err = runEnroll(nil, []string{address})
	os.Stdout, enrollReplace = stdout, false
	w.Close()
	printed, _ := io.ReadAll(r)
	return string(printed), err
}

func next(t *testing.T, hellos <-chan *link.Hello) *link.Hello {
	t.Helper()
	select {
	case hello := <-hellos:
		return hello
	case <-time.After(linktest.Wait):
		t.Fatal("no machine connected")
		return nil
	}
}

// useConfig points the commands' flags at cfg's file and data.
func useConfig(t *testing.T, cfg *config.Config) {
	t.Helper()
	flags := [2]string{configPath, dataPath}
	configPath, dataPath = filepath.Join(t.TempDir(), "mega.yaml"), cfg.Data
	if err := os.WriteFile(configPath, []byte("listen: "+cfg.Listen+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { configPath, dataPath = flags[0], flags[1] })
}

func running(t *testing.T, cfg *config.Config) (stop func()) {
	t.Helper()
	inst, err := start(cfg)
	if err != nil {
		t.Fatal(err)
	}
	go func() { _ = inst.server.Serve(inst.listener) }()
	stopped := false
	stop = func() {
		if !stopped {
			stopped = true
			inst.stop()
			_ = inst.server.Close()
			inst.release()
		}
	}
	t.Cleanup(stop)
	return stop
}

// a machine enrolled while mega is stopped connects when it starts, and one
// enrolled while it runs connects at once.
func TestEnrollingBeforeAndAfterMegaStarts(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	address, hellos := enrolling(t)
	cfg := scratchConfig(t, freePort(t), t.TempDir())
	useConfig(t, cfg)

	printed, err := enroll(t, false, address, "token one")
	if err != nil || !strings.Contains(printed, "enrolled as 'fortyfive'") || !strings.Contains(printed, "when it next starts") {
		t.Fatalf("with mega stopped: %v\n%s", err, printed)
	}
	if hello := next(t, hellos); hello.Token != "token one" {
		t.Errorf("the token given: %+v", hello)
	}
	stop := running(t, cfg)
	if hello := next(t, hellos); hello.Environment != "e1" || hello.Credential != "credential 1" {
		t.Errorf("at start: %+v", hello)
	}

	// another enrollment needs saying so, and the running mega takes it up.
	if _, err := enroll(t, false, address, "token two"); err == nil || !strings.Contains(err.Error(), "--replace") {
		t.Errorf("enrolling over an enrollment: %v", err)
	}
	printed, err = enroll(t, true, address, "token two")
	if err != nil || !strings.Contains(printed, "is connecting") || strings.Contains(printed, "token two") || strings.Contains(printed, "credential 3") {
		t.Errorf("with mega running: %v\n%s", err, printed)
	}
	if hello := next(t, hellos); hello.Token != "token two" {
		t.Errorf("the token given: %+v", hello)
	}
	if hello := next(t, hellos); hello.Environment != "e3" || hello.Credential != "credential 3" {
		t.Errorf("after a reload: %+v", hello)
	}
	stop()

	// the stopped mega's address is still in its lock file. whatever answers
	// there now is not taken for it.
	other := scratchConfig(t, cfg.Listen, t.TempDir())
	running(t, other)
	printed, err = enroll(t, true, address, "token three")
	if err != nil || !strings.Contains(printed, "when it next starts") || !strings.Contains(printed, "another data directory") {
		t.Errorf("with another mega at the old address: %v\n%s", err, printed)
	}
}

// mega starts and works with an enrollment it cannot read.
func TestADamagedEnrollmentDoesNotStopMega(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	address, _ := enrolling(t)
	cfg := scratchConfig(t, freePort(t), t.TempDir())
	useConfig(t, cfg)
	if err := os.WriteFile(cfg.EnrollmentPath(), []byte("version: ["), 0o600); err != nil {
		t.Fatal(err)
	}
	running(t, cfg)
	resp, err := http.Get("http://" + cfg.Listen + "/api/state")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("the state: %v, %v", resp, err)
	}
	resp.Body.Close()
	if _, err := enroll(t, false, address, "a token"); err == nil || !strings.Contains(err.Error(), "--replace") {
		t.Errorf("enrolling over it: %v", err)
	}
	if printed, err := enroll(t, true, address, "a token"); err != nil || !strings.Contains(printed, "is connecting") {
		t.Errorf("replacing it: %v\n%s", err, printed)
	}
}

// a page from elsewhere cannot ask for a reload, and central cannot either.
func TestOnlyThisMachineAsksForAReload(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	cfg := scratchConfig(t, freePort(t), t.TempDir())
	inst, err := start(cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		inst.stop()
		inst.listener.Close()
		inst.release()
	})
	go func() { _ = inst.server.Serve(inst.listener) }()
	ask := func(edit func(*http.Request)) int {
		t.Helper()
		req, err := http.NewRequest(http.MethodPost, "http://"+cfg.Listen+"/api/enrollment/reload", nil)
		if err != nil {
			t.Fatal(err)
		}
		edit(req)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		return resp.StatusCode
	}
	if got := ask(func(*http.Request) {}); got != http.StatusOK {
		t.Errorf("this machine: %d", got)
	}
	if got := ask(func(r *http.Request) { r.Header.Set("Origin", "https://evil.example") }); got != http.StatusForbidden {
		t.Errorf("another origin: %d", got)
	}
	if got := ask(func(r *http.Request) { r.Host = "evil.example" }); got != http.StatusForbidden {
		t.Errorf("another host: %d", got)
	}
}

// what cannot be reached leaves the machine as it was.
func TestAnEnrollmentThatFailsChangesNothing(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	address, hellos := enrolling(t)
	cfg := scratchConfig(t, freePort(t), t.TempDir())
	useConfig(t, cfg)
	if _, err := enroll(t, false, address, " "); err == nil || !strings.Contains(err.Error(), "no token") {
		t.Errorf("no token: %v", err)
	}
	centralRoots = x509.NewCertPool()
	if _, err := enroll(t, false, address, "a token"); err == nil || !strings.Contains(err.Error(), "nothing was changed") || strings.Contains(err.Error(), "a token") {
		t.Errorf("an untrusted central: %v", err)
	}
	if e, err := enrollment.Load(cfg.EnrollmentPath()); e != nil || err != nil {
		t.Errorf("an enrollment was saved: %+v, %v", e, err)
	}
	if len(hellos) != 0 {
		t.Error("the token was sent")
	}
}

func TestCentralsAddress(t *testing.T) {
	for given, want := range map[string]string{
		"mega.example":      "mega.example:6345",
		"mega.example:7000": "mega.example:7000",
	} {
		if got, err := centralAddress(given); err != nil || got != want {
			t.Errorf("%q: %q, %v", given, got, err)
		}
	}
	for _, given := range []string{"", ":6345", "https://mega.example", "mega.example/", "mega.example:0", "mega.example:x", "someone@mega.example"} {
		if got, err := centralAddress(given); err == nil {
			t.Errorf("%q: taken as %q", given, got)
		}
	}
}

// central itself answers on its UDP port, and holds it alone.
func TestCentralTakesEnvironments(t *testing.T) {
	path := centralConfig(t)
	answerWith(t, "operator", "a long password", "a long password")
	if err := runCentralPassword(nil, nil); err != nil {
		t.Fatal(err)
	}
	cfg := loadCentral(t, path)
	inst, err := startCentral(cfg)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	served := make(chan struct{})
	go func() {
		defer close(served)
		inst.central.ServeEnvironments(ctx, inst.environments)
	}()
	defer func() {
		cancel()
		<-served
		inst.listener.Close()
		inst.release()
	}()

	// another central may share neither port.
	dataPath = t.TempDir()
	answerWith(t, "operator", "a long password", "a long password")
	if err := runCentralPassword(nil, nil); err != nil {
		t.Fatal(err)
	}
	second := loadCentral(t, path)
	second.Listen, second.Data, second.Quic.Listen = freePort(t), dataPath, inst.environments.Addr().String()
	if _, err := startCentral(second); err == nil || !strings.Contains(err.Error(), "quic.listen") {
		t.Errorf("a second central on the UDP port: %v", err)
	}

	chain, err := os.ReadFile(cfg.Quic.Certificate)
	if err != nil {
		t.Fatal(err)
	}
	block, _ := pem.Decode(chain)
	certificate, err := x509.ParseCertificate(block.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	roots := x509.NewCertPool()
	roots.AddCert(certificate)
	address := fmt.Sprintf("localhost:%d", inst.environments.Addr().(*net.UDPAddr).Port)
	if _, _, err := enrollment.Enroll(context.Background(), address, "not a token", roots); err != enrollment.ErrTokenRefused {
		t.Errorf("a token central never issued: %v", err)
	}
}

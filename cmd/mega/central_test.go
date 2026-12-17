package main

import (
	"bufio"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/pem"
	"fmt"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"golang.org/x/sys/unix"

	"github.com/michaelquigley/mega/internal/config"
)

// centralConfig writes a config central can start on, its certificate made
// for the test, and points the commands' flags at it.
func centralConfig(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	template := &x509.Certificate{SerialNumber: big.NewInt(1), DNSNames: []string{"mega.example", "localhost"}, NotAfter: time.Now().Add(time.Hour)}
	chain, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	private, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	for name, block := range map[string]*pem.Block{"chain.pem": {Type: "CERTIFICATE", Bytes: chain}, "key.pem": {Type: "PRIVATE KEY", Bytes: private}} {
		if err := os.WriteFile(filepath.Join(dir, name), pem.EncodeToMemory(block), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	path := filepath.Join(dir, "central.yaml")
	body := fmt.Sprintf("origin: https://mega.example\nlisten: %s\ndata: %[2]s/data\nquic:\n  listen: 127.0.0.1:0\n  certificate: %[2]s/chain.pem\n  key: %[2]s/key.pem\n", freePort(t), dir)
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	flags := [3]string{configPath, dataPath, listenAddr}
	configPath, dataPath, listenAddr = path, "", ""
	t.Cleanup(func() { configPath, dataPath, listenAddr = flags[0], flags[1], flags[2] })
	return path
}

func loadCentral(t *testing.T, path string) *config.Central {
	t.Helper()
	cfg, err := config.LoadCentral(path, "", "")
	if err != nil {
		t.Fatal(err)
	}
	if err := cfg.Validate(); err != nil {
		t.Fatal(err)
	}
	return cfg
}

// answerWith gives the next command these lines on standard input.
func answerWith(t *testing.T, lines ...string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "stdin")
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	stdin := os.Stdin
	os.Stdin = f
	t.Cleanup(func() {
		os.Stdin = stdin
		f.Close()
	})
}

// central starts only once its login is set up, and the login changes only
// while central is stopped.
func TestCentralNeedsALoginSetWhileItIsStopped(t *testing.T) {
	path := centralConfig(t)
	if _, err := startCentral(loadCentral(t, path)); err == nil || !strings.Contains(err.Error(), "mega central password") {
		t.Fatalf("with no login: %v", err)
	}
	answerWith(t, "operator", "a long password", "another password")
	if err := runCentralPassword(nil, nil); err == nil || !strings.Contains(err.Error(), "differ") {
		t.Errorf("two passwords that differ: %v", err)
	}
	answerWith(t, "operator", "a long password", "a long password")
	if err := runCentralPassword(nil, nil); err != nil {
		t.Fatal(err)
	}
	// the refusals above let the port and the data directory go.
	inst, err := startCentral(loadCentral(t, path))
	if err != nil {
		t.Fatal(err)
	}
	answerWith(t, "operator", "a long password", "a long password")
	if err := runCentralPassword(nil, nil); err == nil || !strings.Contains(err.Error(), "already running") {
		t.Errorf("a password change while central runs: %v", err)
	}
	second := loadCentral(t, path)
	second.Listen = freePort(t)
	if _, err := startCentral(second); err == nil || !strings.Contains(err.Error(), "already running") {
		t.Errorf("a second central on the data directory: %v", err)
	}
	if _, err := startCentral(loadCentral(t, path)); err == nil || !strings.Contains(err.Error(), "already in use") {
		t.Errorf("a second central on the port: %v", err)
	}
	inst.listener.Close()
	inst.release()

	// the username may be kept by answering with nothing.
	answerWith(t, "", "a long password", "a long password")
	if err := runCentralPassword(nil, nil); err != nil {
		t.Errorf("keeping the username: %v", err)
	}
}

func TestCentralSaysItsCertificateCannotBeRead(t *testing.T) {
	path := centralConfig(t)
	cfg := loadCentral(t, path)
	cfg.Quic.Key = cfg.Quic.Certificate
	_, err := startCentral(cfg)
	if err == nil || !strings.Contains(err.Error(), "quic.certificate") {
		t.Errorf("a certificate given as the key: %v", err)
	}
	l, err := net.Listen("tcp", cfg.Listen)
	if err != nil {
		t.Fatalf("the refused start kept the port: %v", err)
	}
	l.Close()
}

// a password typed at a terminal is not echoed, and the echo is back after.
func TestAPasswordIsNotEchoed(t *testing.T) {
	master, err := os.OpenFile("/dev/ptmx", os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("no pseudo-terminal: %v", err)
	}
	defer master.Close()
	if err := unix.IoctlSetPointerInt(int(master.Fd()), unix.TIOCSPTLCK, 0); err != nil {
		t.Fatal(err)
	}
	n, err := unix.IoctlGetInt(int(master.Fd()), unix.TIOCGPTN)
	if err != nil {
		t.Fatal(err)
	}
	slave, err := os.OpenFile("/dev/pts/"+strconv.Itoa(n), os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer slave.Close()
	echoes := func() bool {
		attributes, err := unix.IoctlGetTermios(int(slave.Fd()), getTermios)
		if err != nil {
			t.Fatal(err)
		}
		return attributes.Lflag&unix.ECHO != 0
	}
	if !echoes() {
		t.Fatal("the terminal does not echo to begin with")
	}
	stdin := os.Stdin
	os.Stdin = slave
	defer func() { os.Stdin = stdin }()

	type result struct {
		answer string
		err    error
	}
	answered := make(chan result, 1)
	go func() {
		answer, err := askUnseen(bufio.NewReader(slave), "")
		answered <- result{answer, err}
	}()
	for deadline := time.Now().Add(5 * time.Second); echoes(); time.Sleep(time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatal("the echo stayed on")
		}
	}
	if _, err := master.WriteString("a long password\n"); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-answered:
		if got.err != nil || got.answer != "a long password" {
			t.Errorf("read %q, %v", got.answer, got.err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the answer was never read")
	}
	if !echoes() {
		t.Error("the echo was left off")
	}
}

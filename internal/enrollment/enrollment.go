// Package enrollment is an environment's side of belonging to a central: the
// file that says which, the exchange that earns it, and the one connection
// held to it.
package enrollment

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/link"
)

const currentVersion = 1

// Enrollment is what this installation keeps of its place at a central. it
// holds the credential, so its file is the operator's alone to read.
type Enrollment struct {
	Version int
	// Central is the host and UDP port central takes connections at. the
	// host is also the name its certificate must carry.
	Central string
	// Environment is what central calls this installation, for good.
	Environment string
	Credential  string
}

// Load reads the enrollment at path, or nil where there is none.
func Load(path string) (*Enrollment, error) {
	e := &Enrollment{}
	err := dd.BindYAMLFile(e, path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("reading the enrollment '%s': %w", path, err)
	}
	if e.Version != currentVersion {
		return nil, fmt.Errorf("the enrollment '%s' has version %d, this build reads %d", path, e.Version, currentVersion)
	}
	if _, _, err := net.SplitHostPort(e.Central); err != nil || e.Environment == "" || e.Credential == "" {
		return nil, fmt.Errorf("the enrollment '%s' is incomplete", path)
	}
	return e, nil
}

// Save writes the enrollment to path, in place of any other.
func (e *Enrollment) Save(path string) error {
	body, err := dd.UnbindYAML(e)
	if err != nil {
		return err
	}
	if err := durable.Replace(path, body); err != nil {
		return err
	}
	return durable.SyncDir(filepath.Dir(path))
}

var (
	// ErrTokenRefused is central knowing no such token.
	ErrTokenRefused = errors.New("central refused the token: it has been used, has expired or was not issued there")
	// ErrUncertain is an exchange that broke off with the token sent, so
	// central may have enrolled this machine and its answer been lost.
	ErrUncertain = errors.New("central's answer never came, so it may have enrolled this machine")
)

// Enroll trades a token for an enrollment at central, and returns it with
// the name central has for it. it is tried once. an error that is not one of
// the two above, or a link.MismatchError, came before the token was sent. in
// every case but ErrUncertain the token stands as it did.
func Enroll(ctx context.Context, central, token string, roots *x509.CertPool) (*Enrollment, string, error) {
	conn, err := link.Connect(ctx, central, trust(central, roots))
	if err != nil {
		return nil, "", err
	}
	defer conn.CloseWithError(0, "")
	reply, err := link.Greet(ctx, conn, &link.Hello{Version: link.Version, Token: token})
	var mismatch *link.MismatchError
	switch {
	case errors.As(err, &mismatch):
		return nil, "", err
	case err != nil:
		return nil, "", fmt.Errorf("%w (%v)", ErrUncertain, err)
	case reply.Refused:
		return nil, "", ErrTokenRefused
	case reply.Environment == "" || reply.Credential == "":
		return nil, "", ErrUncertain
	}
	return &Enrollment{Version: currentVersion, Central: central, Environment: reply.Environment, Credential: reply.Credential}, reply.Name, nil
}

// trust holds central to its name, vouched for by roots, the system's when
// nil.
func trust(central string, roots *x509.CertPool) *tls.Config {
	host, _, _ := net.SplitHostPort(central)
	return &tls.Config{ServerName: host, RootCAs: roots}
}

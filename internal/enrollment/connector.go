package enrollment

import (
	"context"
	"crypto/x509"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/link"
)

// the waits between attempts to reach central, as the page's own are
// (ui/src/stream.ts): doubling from the first to the last.
const (
	firstWait = 500 * time.Millisecond
	lastWait  = 8 * time.Second
)

// errRevoked is central saying it knows no such enrollment.
var errRevoked = errors.New("central does not know this machine's enrollment, so it was revoked there; run 'mega enroll' to join again")

// Connector holds this installation's one connection to the central it is
// enrolled at, and central's requests on it go to a handler. with no
// enrollment it does nothing.
type Connector struct {
	path    string
	handler http.Handler
	roots   *x509.CertPool
	// wait sleeps between attempts, and reports whether ctx still stands. it
	// is a field, as the protocol is, for a test to set.
	wait     func(ctx context.Context, d time.Duration) bool
	protocol int

	// mu is held through a reload, so there is never more than one run.
	mu     sync.Mutex
	stop   func() // ends the run under way and waits for it
	closed bool
}

var errClosed = errors.New("mega is stopping")

// NewConnector is a connector for the enrollment kept at path, which nothing
// reads until Reload. roots are what central's certificate is verified
// against, the system's when nil.
func NewConnector(path string, handler http.Handler, roots *x509.CertPool) *Connector {
	return &Connector{path: path, handler: handler, roots: roots, wait: sleep, protocol: link.Version, stop: func() {}}
}

func sleep(ctx context.Context, d time.Duration) bool {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-timer.C:
		return true
	case <-ctx.Done():
		return false
	}
}

// Reload reads the enrollment again and connects by it, dropping whatever
// connection or attempt there was. it returns the environment's id, empty
// where there is no enrollment, without waiting for the connection. an
// enrollment that cannot be read changes nothing.
func (c *Connector) Reload() (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return "", errClosed
	}
	enrolled, err := Load(c.path)
	if err != nil {
		return "", err
	}
	c.stop()
	c.stop = func() {}
	if enrolled == nil {
		return "", nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		c.run(ctx, enrolled)
	}()
	c.stop = func() {
		cancel()
		<-done
	}
	return enrolled.Environment, nil
}

// Close drops the connection and makes no more, whatever is asked.
func (c *Connector) Close() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.stop()
	c.stop = func() {}
	c.closed = true
}

// run connects, and connects again whenever it has to, until ctx ends or
// central says the enrollment is revoked.
func (c *Connector) run(ctx context.Context, enrolled *Enrollment) {
	next := firstWait
	said := ""
	for {
		connected, err := c.hold(ctx, enrolled)
		if ctx.Err() != nil {
			return
		}
		if errors.Is(err, errRevoked) {
			dl.Errorf("central at '%s': %v", enrolled.Central, err)
			return
		}
		if connected {
			next, said = firstWait, ""
		}
		// an outage can last all night: each reason is said once.
		if reason := err.Error(); reason != said {
			dl.Warnf("not connected to central at '%s', and trying until it is: %v", enrolled.Central, err)
			said = reason
		}
		if !c.wait(ctx, next) {
			return
		}
		next = min(2*next, lastWait)
	}
}

// hold makes one connection and serves central on it until it ends, and
// returns whether central took it and why there is none now.
func (c *Connector) hold(ctx context.Context, enrolled *Enrollment) (connected bool, err error) {
	conn, err := link.Connect(ctx, enrolled.Central, trust(enrolled.Central, c.roots))
	if err != nil {
		return false, err
	}
	defer conn.CloseWithError(0, "")
	reply, err := link.Greet(ctx, conn, &link.Hello{Version: c.protocol, Environment: enrolled.Environment, Credential: enrolled.Credential})
	if err != nil {
		return false, err
	}
	if reply.Refused {
		return false, errRevoked
	}
	dl.Infof("connected to central at '%s'", enrolled.Central)
	server := &http.Server{Handler: c.handler, ReadHeaderTimeout: 10 * time.Second}
	defer server.Close()
	defer context.AfterFunc(ctx, func() { conn.CloseWithError(0, "") })()
	return true, server.Serve(link.Streams(conn))
}

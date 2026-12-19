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
	mu sync.Mutex
	// current is the run under way, nil for none. closed is that mega is
	// stopping, and makes no more.
	current *running
	closed  bool
}

// running is one run of connecting. cancel ends it, connection and all;
// settle lets it make no new connection, keeping the one it has; done is
// closed as it ends.
type running struct {
	cancel context.CancelFunc
	settle context.CancelFunc
	done   chan struct{}
}

// stop ends the run and waits for it.
func (r *running) stop() {
	r.cancel()
	<-r.done
}

var errClosed = errors.New("mega is stopping")

// NewConnector is a connector for the enrollment kept at path, which nothing
// reads until Reload. roots are what central's certificate is verified
// against, the system's when nil.
func NewConnector(path string, handler http.Handler, roots *x509.CertPool) *Connector {
	return &Connector{path: path, handler: handler, roots: roots, wait: sleep, protocol: link.Version}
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
	if c.current != nil {
		c.current.stop()
		c.current = nil
	}
	if enrolled == nil {
		return "", nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	more, settle := context.WithCancel(ctx)
	r := &running{cancel: cancel, settle: settle, done: make(chan struct{})}
	go func() {
		defer close(r.done)
		c.run(ctx, more, enrolled)
	}()
	c.current = r
	return enrolled.Environment, nil
}

// StopRedial keeps the connection there is, if any, and makes no other: an
// orderly stop has begun, and only that connection can carry what it says to
// central. an attempt under way is given up, and a reload is refused from
// now.
func (c *Connector) StopRedial() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.closed = true
	if c.current != nil {
		c.current.settle()
	}
}

// Finish waits, until ctx ends, for the connection there is to end, and then
// closes. central ends it once it has heard the stop's last word and has
// whatever answer it was owed. a central that is not connected has nothing
// to wait for.
func (c *Connector) Finish(ctx context.Context) {
	c.StopRedial()
	c.mu.Lock()
	current := c.current
	c.mu.Unlock()
	if current != nil {
		select {
		case <-current.done:
		case <-ctx.Done():
		}
	}
	c.Close()
}

// Close drops the connection and makes no more, whatever is asked.
func (c *Connector) Close() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.current != nil {
		c.current.stop()
		c.current = nil
	}
	c.closed = true
}

// run connects, and connects again whenever it has to, until more ends or
// central says the enrollment is revoked. a connection is held until ctx
// ends: more ending only stops another being made.
func (c *Connector) run(ctx, more context.Context, enrolled *Enrollment) {
	next := firstWait
	said := ""
	for {
		connected, err := c.hold(ctx, more, enrolled)
		if more.Err() != nil {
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
		if !c.wait(more, next) {
			return
		}
		next = min(2*next, lastWait)
	}
}

// hold makes one connection, while more stands, and serves central on it
// until it ends or ctx does, and returns whether central took it and why
// there is none now.
func (c *Connector) hold(ctx, more context.Context, enrolled *Enrollment) (connected bool, err error) {
	conn, err := link.Connect(more, enrolled.Central, trust(enrolled.Central, c.roots))
	if err != nil {
		return false, err
	}
	defer conn.CloseWithError(0, "")
	reply, err := link.Greet(more, conn, &link.Hello{Version: c.protocol, Environment: enrolled.Environment, Credential: enrolled.Credential})
	if err == nil && more.Err() != nil {
		err = more.Err()
	}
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

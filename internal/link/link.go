// Package link carries HTTP between an environment and central over one QUIC
// connection. the environment opens the connection and central makes the
// requests: each is one HTTP/1.1 exchange on a stream of its own, so a slow
// one holds up no other. nothing above it knows that it is not TCP.
package link

import (
	"context"
	"crypto/tls"
	"fmt"
	"net"
	"net/http"
	"time"

	"github.com/quic-go/quic-go"
)

// protocol names the link in the TLS handshake (ALPN), whatever Version is:
// ends that speak different versions must still get far enough to say so.
const protocol = "mega"

const (
	// keepAlive holds a connection open while nothing is said on it, and
	// lostAfter is how long one end hears nothing before it takes the other
	// for gone. it is longer than the event stream's heartbeat, 20 seconds.
	keepAlive = 10 * time.Second
	lostAfter = 30 * time.Second
)

// centralEnd is central's side. its windows are how much it takes unread, of one stream and of all of them.
// a download whose reader stops holds its stream's share until it is given
// up, so the connection's is meant to be well beyond what a couple of them
// hold: a command and the event stream get through with two stalled. quic-go
// raises a stream's as it is read, to six times this unless told otherwise:
// the cap is what keeps the two in proportion. an environment opens one
// stream, for its hello.
var centralEnd = &quic.Config{
	MaxStreamReceiveWindow:         1 << 20,
	InitialConnectionReceiveWindow: 8 << 20,
	MaxIncomingStreams:             1,
	MaxIncomingUniStreams:          -1,
	KeepAlivePeriod:                keepAlive,
	MaxIdleTimeout:                 lostAfter,
}

var environmentEnd = &quic.Config{
	MaxIncomingUniStreams: -1,
	KeepAlivePeriod:       keepAlive,
	MaxIdleTimeout:        lostAfter,
}

// Listen takes environments' connections on a UDP address, for central. conf
// carries central's certificate.
func Listen(addr string, conf *tls.Config) (*quic.Listener, error) {
	return quic.ListenAddr(addr, named(conf), centralEnd)
}

// Connect opens an environment's connection to central at a host and UDP
// port. conf names the server and the roots its certificate is verified
// against. the host is looked up here because quic-go's own lookup outlasts
// ctx, and for IPv4 because that is all quic-go dials from.
func Connect(ctx context.Context, addr string, conf *tls.Config) (*quic.Conn, error) {
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		return nil, err
	}
	found, err := net.DefaultResolver.LookupNetIP(ctx, "ip4", host)
	if err != nil {
		return nil, err
	}
	return quic.DialAddr(ctx, net.JoinHostPort(found[0].Unmap().String(), port), named(conf), environmentEnd)
}

func named(conf *tls.Config) *tls.Config {
	conf = conf.Clone()
	conf.NextProtos = []string{protocol}
	return conf
}

// Open opens a stream to the environment as a net.Conn, for central to make
// one exchange on. it waits while the environment has as many open as it
// takes. the environment learns of the stream from the first bytes written.
func Open(ctx context.Context, conn *quic.Conn) (net.Conn, error) {
	stream, err := conn.OpenStreamSync(ctx)
	if err != nil {
		return nil, err
	}
	return &streamConn{stream: stream, conn: conn}, nil
}

// Transport makes each request on a fresh stream of conn and never on one
// used before, so none is ever repeated on the transport's own account.
func Transport(conn *quic.Conn) *http.Transport {
	return &http.Transport{
		DialContext:       func(ctx context.Context, _, _ string) (net.Conn, error) { return Open(ctx, conn) },
		DisableKeepAlives: true,
	}
}

// Streams is the listener an environment's HTTP server accepts central's
// streams from. closing it stops accepting and leaves the connection and the
// streams already accepted alone, as a server's Shutdown needs. when the
// connection ends, Accept returns why.
func Streams(conn *quic.Conn) net.Listener {
	ctx, cancel := context.WithCancel(context.Background())
	return &listener{conn: conn, ctx: ctx, cancel: cancel}
}

type listener struct {
	conn   *quic.Conn
	ctx    context.Context
	cancel context.CancelFunc
}

func (l *listener) Accept() (net.Conn, error) {
	stream, err := l.conn.AcceptStream(l.ctx)
	if l.ctx.Err() != nil {
		return nil, net.ErrClosed
	}
	if err != nil {
		// wrapped, so that no such error passes for a net.Error that an HTTP
		// server takes as temporary and accepts again after.
		return nil, fmt.Errorf("the connection ended: %w", err)
	}
	return &streamConn{stream: stream, conn: l.conn}, nil
}

func (l *listener) Close() error {
	l.cancel()
	return nil
}

func (l *listener) Addr() net.Addr { return l.conn.LocalAddr() }

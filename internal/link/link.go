// Package link carries HTTP between an environment and central over one QUIC
// connection. the environment opens the connection and central makes the
// requests: each is one HTTP/1.1 exchange on a stream of its own, so a slow
// one holds up no other. nothing above it knows that it is not TCP.
package link

import (
	"context"
	"crypto/tls"
	"net"
	"net/http"

	"github.com/quic-go/quic-go"
)

// protocol names the link in the TLS handshake (ALPN).
const protocol = "mega"

// windows is how much central takes unread, of one stream and of all of them.
// a download whose reader stops holds its stream's share until it is given
// up, so the connection's is meant to be well beyond what a couple of them
// hold: a command and the event stream get through with two stalled. quic-go
// raises a stream's as it is read, to six times this unless told otherwise:
// the cap is what keeps the two in proportion.
var windows = &quic.Config{
	MaxStreamReceiveWindow:         1 << 20,
	InitialConnectionReceiveWindow: 8 << 20,
}

// Listen takes environments' connections on a UDP address, for central. conf
// carries central's certificate.
func Listen(addr string, conf *tls.Config) (*quic.Listener, error) {
	return quic.ListenAddr(addr, named(conf), windows)
}

// Connect opens an environment's connection to central at a UDP address. conf
// names the server and the roots its certificate is verified against.
func Connect(ctx context.Context, addr string, conf *tls.Config) (*quic.Conn, error) {
	return quic.DialAddr(ctx, addr, named(conf), nil)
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
		return nil, err
	}
	return &streamConn{stream: stream, conn: l.conn}, nil
}

func (l *listener) Close() error {
	l.cancel()
	return nil
}

func (l *listener) Addr() net.Addr { return l.conn.LocalAddr() }

package link

import (
	"net"
	"sync"
	"sync/atomic"
	"time"

	"github.com/quic-go/quic-go"
)

// abandoned is the code sent with a direction given up unfinished. it says
// nothing more: what went wrong, if anything did, is the exchange's to say.
const abandoned quic.StreamErrorCode = 0

// streamConn is one QUIC stream as a net.Conn. a stream ends its two
// directions separately, and its Close finishes only the sending one, never
// to be called during a Write. a net.Conn's Close ends both and unblocks
// whatever is waiting on either.
type streamConn struct {
	stream *quic.Stream
	conn   *quic.Conn
	closed atomic.Bool
	// writing is held through each Write and while the sending direction is
	// finished, so the two never overlap.
	writing sync.Mutex
}

func (c *streamConn) Read(p []byte) (int, error) {
	n, err := c.stream.Read(p)
	return n, c.fault(err)
}

func (c *streamConn) Write(p []byte) (int, error) {
	c.writing.Lock()
	defer c.writing.Unlock()
	n, err := c.stream.Write(p)
	return n, c.fault(err)
}

// fault is the error a call reports: once the conn is closed here, that and
// not what the stream made of it.
func (c *streamConn) fault(err error) error {
	if err != nil && c.closed.Load() {
		return net.ErrClosed
	}
	return err
}

// Close ends both directions without waiting for the peer. what was written
// is still delivered, unless a Write is under way: that one is cut off, since
// a writer blocked on a peer that has stopped reading may never return.
func (c *streamConn) Close() error {
	if c.closed.Swap(true) {
		return net.ErrClosed
	}
	c.stream.CancelRead(abandoned)
	if !c.writing.TryLock() {
		c.stream.CancelWrite(abandoned)
		return nil
	}
	defer c.writing.Unlock()
	// this fails only where the peer has given up reading already, which
	// leaves nothing to finish.
	_ = c.stream.Close()
	return nil
}

func (c *streamConn) LocalAddr() net.Addr  { return c.conn.LocalAddr() }
func (c *streamConn) RemoteAddr() net.Addr { return c.conn.RemoteAddr() }

func (c *streamConn) SetDeadline(t time.Time) error      { return c.stream.SetDeadline(t) }
func (c *streamConn) SetReadDeadline(t time.Time) error  { return c.stream.SetReadDeadline(t) }
func (c *streamConn) SetWriteDeadline(t time.Time) error { return c.stream.SetWriteDeadline(t) }

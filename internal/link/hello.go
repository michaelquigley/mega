package link

import (
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/quic-go/quic-go"
)

// Version is the mega protocol this build speaks. it goes up only with a
// change that keeps a central and an environment of different builds from
// working together, and each build speaks one.
const Version = 1

const (
	// helloTimeout bounds the opening exchange, each end on its own.
	helloTimeout = 10 * time.Second
	// maxHello bounds each of its two messages.
	maxHello = 4096
)

// Hello is the first thing an environment says, on the first stream it
// opens. Reply is central's answer. the two are read before either end knows
// what the other speaks, so these stay as they are whatever Version becomes:
// the ALPN name, the framing (a four-byte big-endian length, then JSON), and
// the version in each message. a reply in another version is the refusal, and
// nothing else in it counts.
//
// neither end cancels the stream once it has its message: the other may not
// have finished its side yet, and would take that for a failed exchange.
type Hello struct {
	Version int
	// Token asks to enroll.
	Token string `dd:",+omitempty"`
	// Environment and Credential are what enrolling gave one that returns.
	Environment string `dd:",+omitempty"`
	Credential  string `dd:",+omitempty"`
}

// Reply is central's answer to a Hello.
type Reply struct {
	Version int
	// Refused is set when central knows no such token, or no such
	// enrollment. it is central's decision, never a failure on the way to one.
	Refused bool `dd:",+omitempty"`
	// Environment, Name and Credential answer a token that was taken.
	Environment string `dd:",+omitempty"`
	Name        string `dd:",+omitempty"`
	Credential  string `dd:",+omitempty"`
}

// MismatchError is a central and an environment that speak different
// protocols. nothing is carried between them until one is updated.
type MismatchError struct {
	Environment int
	Central     int
}

func (e *MismatchError) Error() string {
	older := "central"
	if e.Environment < e.Central {
		older = "mega on this machine"
	}
	return fmt.Sprintf("this machine speaks protocol %d and central speaks %d; update %s", e.Environment, e.Central, older)
}

// Greet makes an environment's opening exchange. an error other than a
// MismatchError leaves open whether central acted on the hello.
func Greet(ctx context.Context, conn *quic.Conn, hello *Hello) (*Reply, error) {
	ctx, cancel := context.WithTimeout(ctx, helloTimeout)
	defer cancel()
	stream, err := conn.OpenStreamSync(ctx)
	if err != nil {
		return nil, err
	}
	defer bound(ctx, stream)()
	if err := writeMessage(stream, hello); err != nil {
		return nil, err
	}
	if err := stream.Close(); err != nil {
		return nil, err
	}
	reply := &Reply{}
	if err := readMessage(stream, reply); err != nil {
		return nil, err
	}
	if reply.Version != hello.Version {
		return nil, &MismatchError{Environment: hello.Version, Central: reply.Version}
	}
	return reply, nil
}

// Hear takes an environment's hello, for central to answer with the function
// it returns. the two share one deadline, so a peer that connects and says
// nothing is given up.
func Hear(ctx context.Context, conn *quic.Conn) (*Hello, func(*Reply) error, error) {
	ctx, cancel := context.WithTimeout(ctx, helloTimeout)
	defer cancel()
	stream, err := conn.AcceptStream(ctx)
	if err != nil {
		return nil, nil, err
	}
	deadline, _ := ctx.Deadline()
	if err := stream.SetDeadline(deadline); err != nil {
		return nil, nil, err
	}
	hello := &Hello{}
	if err := readMessage(stream, hello); err != nil {
		return nil, nil, err
	}
	answer := func(reply *Reply) error {
		if err := writeMessage(stream, reply); err != nil {
			return err
		}
		return stream.Close()
	}
	return hello, answer, nil
}

// bound cuts the stream's reads and writes off when ctx ends, until the
// function it returns is called.
func bound(ctx context.Context, stream *quic.Stream) func() bool {
	return context.AfterFunc(ctx, func() { _ = stream.SetDeadline(time.Unix(1, 0)) })
}

func writeMessage(w io.Writer, message any) error {
	body, err := dd.UnbindJSON(message)
	if err != nil {
		return err
	}
	if len(body) > maxHello {
		return errors.New("the message is too long")
	}
	_, err = w.Write(append(binary.BigEndian.AppendUint32(nil, uint32(len(body))), body...))
	return err
}

// readMessage reports a message that cannot be read without quoting it,
// since it may hold a token or a credential.
func readMessage(r io.Reader, message any) error {
	var size [4]byte
	if _, err := io.ReadFull(r, size[:]); err != nil {
		return err
	}
	n := binary.BigEndian.Uint32(size[:])
	if n > maxHello {
		return fmt.Errorf("a message of %d bytes is over the limit of %d", n, maxHello)
	}
	body := make([]byte, n)
	if _, err := io.ReadFull(r, body); err != nil {
		return err
	}
	if err := dd.BindJSON(message, body); err != nil {
		return errors.New("the message could not be read")
	}
	return nil
}

package link_test

import (
	"context"
	"encoding/binary"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
)

// hello makes the opening exchange, with central in one version and the
// environment in another.
func hello(t *testing.T, environment, central int) (heard *link.Hello, reply *link.Reply, err error) {
	t.Helper()
	environmentEnd, centralEnd := linktest.Listen(t).Connect(t)
	answered := result(func() error {
		var answer func(*link.Reply) error
		var err error
		if heard, answer, err = link.Hear(context.Background(), centralEnd); err != nil {
			return err
		}
		return answer(&link.Reply{Version: central, Name: "fortyfive"})
	})
	reply, err = link.Greet(context.Background(), environmentEnd, &link.Hello{Version: environment, Token: "a token"})
	if failed := within(t, "central's answer", answered); failed != nil {
		t.Fatal(failed)
	}
	return heard, reply, err
}

// each end learns the other's version, and which side is older, whichever it
// is.
func TestTheOpeningExchange(t *testing.T) {
	heard, reply, err := hello(t, 1, 1)
	if err != nil || heard.Version != 1 || heard.Token != "a token" || reply.Name != "fortyfive" {
		t.Errorf("the same version: %+v, %+v, %v", heard, reply, err)
	}
	for _, tc := range []struct {
		environment, central int
		update               string
	}{{1, 2, "update mega on this machine"}, {2, 1, "update central"}} {
		heard, _, err := hello(t, tc.environment, tc.central)
		var mismatch *link.MismatchError
		if !errors.As(err, &mismatch) || mismatch.Environment != tc.environment || mismatch.Central != tc.central || !strings.Contains(err.Error(), tc.update) {
			t.Errorf("%d to %d: %v", tc.environment, tc.central, err)
		}
		if heard.Version != tc.environment {
			t.Errorf("%d to %d: central heard %d", tc.environment, tc.central, heard.Version)
		}
	}
}

// each end has its message before the other has finished sending, and leaves
// it to finish.
func TestNeitherEndCutsTheOtherOff(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), linktest.Wait)
	defer cancel()
	frame := func(body string) []byte {
		return append(binary.BigEndian.AppendUint32(nil, uint32(len(body))), body...)
	}
	// long enough for a cancellation to cross loopback.
	const crossing = 50 * time.Millisecond

	environment, central := linktest.Listen(t).Connect(t)
	stream, err := environment.OpenStreamSync(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := stream.Write(frame(`{"version":1}`)); err != nil {
		t.Fatal(err)
	}
	_, answer, err := link.Hear(ctx, central)
	if err != nil {
		t.Fatal(err)
	}
	if err := answer(&link.Reply{Version: 1}); err != nil {
		t.Fatal(err)
	}
	time.Sleep(crossing)
	if err := stream.Close(); err != nil {
		t.Errorf("the environment finishing after central has answered: %v", err)
	}

	environment, central = linktest.Listen(t).Connect(t)
	greeted := result(func() error { _, err := link.Greet(ctx, environment, &link.Hello{Version: 1}); return err })
	if stream, err = central.AcceptStream(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := stream.Write(frame(`{"version":1}`)); err != nil {
		t.Fatal(err)
	}
	if err := within(t, "the reply", greeted); err != nil {
		t.Fatal(err)
	}
	time.Sleep(crossing)
	if err := stream.Close(); err != nil {
		t.Errorf("central finishing after the environment has its reply: %v", err)
	}
}

// what cannot be a hello is refused without being read whole, or quoted.
func TestAHelloOutOfBoundsIsRefused(t *testing.T) {
	for name, sent := range map[string][]byte{
		"too long": binary.BigEndian.AppendUint32(nil, 1<<30),
		"not JSON": append(binary.BigEndian.AppendUint32(nil, 10), "a secret!!"...),
		"cut off":  append(binary.BigEndian.AppendUint32(nil, 100), "{"...),
	} {
		environment, central := linktest.Listen(t).Connect(t)
		stream, err := environment.OpenStreamSync(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		if _, err := stream.Write(sent); err != nil {
			t.Fatal(err)
		}
		stream.Close()
		err = within(t, name, result(func() error { _, _, err := link.Hear(context.Background(), central); return err }))
		if err == nil || strings.Contains(err.Error(), "secret") {
			t.Errorf("%s: %v", name, err)
		}
	}
}

// a peer that connects and says nothing is let go with the context, as it is
// at the deadline.
func TestASilentPeerIsGivenUp(t *testing.T) {
	environment, central := linktest.Listen(t).Connect(t)
	ctx, cancel := context.WithCancel(context.Background())
	heard := result(func() error { _, _, err := link.Hear(ctx, central); return err })
	greeted := result(func() error { _, err := link.Greet(ctx, environment, &link.Hello{Version: 1}); return err })
	// central hears the hello and never answers.
	if err := within(t, "the hello", heard); err != nil {
		t.Fatal(err)
	}
	cancel()
	if err := within(t, "the environment's wait", greeted); err == nil {
		t.Error("the environment took silence for an answer")
	}
}

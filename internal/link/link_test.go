package link_test

import (
	"bytes"
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"testing"
	"time"

	"github.com/quic-go/quic-go"
	"golang.org/x/net/nettest"

	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
)

// pipe returns the two ends of one stream, central's first. a stream reaches
// the environment with its first byte, which pipe sends and takes off.
func pipe(t testing.TB, streams net.Listener, central *quic.Conn) (opened, accepted net.Conn) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), linktest.Wait)
	defer cancel()
	opened, err := link.Open(ctx, central)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := opened.Write([]byte{0}); err != nil {
		t.Fatal(err)
	}
	accepted, err = streams.Accept()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := io.ReadFull(accepted, make([]byte, 1)); err != nil {
		t.Fatal(err)
	}
	return opened, accepted
}

// result runs fn and delivers what it returns, for a call that may block.
func result(fn func() error) <-chan error {
	done := make(chan error, 1)
	go func() { done <- fn() }()
	return done
}

func within(t testing.TB, what string, done <-chan error) error {
	t.Helper()
	select {
	case err := <-done:
		return err
	case <-time.After(linktest.Wait):
		t.Fatalf("timed out waiting for %s", what)
		return nil
	}
}

// a stream keeps the net.Conn contract from both ends: bytes whole and in
// order through a close, deadlines past, present and future, and calls made
// together.
func TestAStreamIsANetConn(t *testing.T) {
	for _, end := range []string{"central", "environment"} {
		t.Run(end, func(t *testing.T) {
			environment, central := linktest.Listen(t).Connect(t)
			streams := link.Streams(environment)
			nettest.TestConn(t, func() (net.Conn, net.Conn, func(), error) {
				c1, c2 := pipe(t, streams, central)
				if end == "environment" {
					c1, c2 = c2, c1
				}
				return c1, c2, func() { c1.Close(); c2.Close() }, nil
			})
		})
	}
}

// closing an end whose write and read are both blocked returns at once and
// frees both, and the write the peer was sending too. a second stream on the
// connection never notices.
func TestCloseFreesBlockedCalls(t *testing.T) {
	for _, end := range []string{"central", "environment"} {
		t.Run(end, func(t *testing.T) {
			environment, central := linktest.Listen(t).Connect(t)
			streams := link.Streams(environment)
			closing, peer := pipe(t, streams, central)
			sibling, siblingPeer := pipe(t, streams, central)
			if end == "environment" {
				closing, peer = peer, closing
			}
			// more than the peer will take unread, so the write cannot return.
			write := result(func() error { _, err := closing.Write(make([]byte, 8<<20)); return err })
			read := result(func() error { _, err := closing.Read(make([]byte, 1)); return err })
			if _, err := io.ReadFull(peer, make([]byte, 1)); err != nil {
				t.Fatal(err)
			}
			select {
			case err := <-write:
				t.Fatalf("the write returned %v with nobody reading", err)
			case err := <-read:
				t.Fatalf("the read returned %v with nobody writing", err)
			default:
			}

			if err := within(t, "the close", result(closing.Close)); err != nil {
				t.Errorf("close: %v", err)
			}
			if err := within(t, "the blocked write", write); !errors.Is(err, net.ErrClosed) {
				t.Errorf("the blocked write: %v, want closed", err)
			}
			if err := within(t, "the blocked read", read); !errors.Is(err, net.ErrClosed) {
				t.Errorf("the blocked read: %v, want closed", err)
			}
			// cut off, not ended: the peer must not take a part for the whole.
			if err := within(t, "the peer's read", result(func() error { _, err := io.Copy(io.Discard, peer); return err })); err == nil {
				t.Error("the peer read a clean end of a write that was cut off")
			}
			if err := within(t, "the peer's write", result(func() error { _, err := peer.Write(make([]byte, 8<<20)); return err })); err == nil {
				t.Error("the peer wrote to an end that was closed")
			}

			echo := result(func() error { _, err := io.Copy(siblingPeer, siblingPeer); return err })
			if _, err := sibling.Write([]byte("still here")); err != nil {
				t.Fatal(err)
			}
			got := make([]byte, len("still here"))
			if err := within(t, "the sibling", result(func() error { _, err := io.ReadFull(sibling, got); return err })); err != nil || string(got) != "still here" {
				t.Errorf("the sibling read %q, %v", got, err)
			}
			sibling.Close()
			within(t, "the sibling's end", echo)
		})
	}
}

// http.Server closes as soon as it has written, and the response is whole
// though its reader comes to it afterwards. a server's Shutdown leaves the
// connection up for the next one.
func TestAResponseSurvivesTheServersClose(t *testing.T) {
	environment, central := linktest.Listen(t).Connect(t)
	body := bytes.Repeat([]byte("mega"), 100_000)
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write(body)
	})}
	served := result(func() error { return server.Serve(link.Streams(environment)) })
	client := &http.Client{Transport: link.Transport(central), Timeout: linktest.Wait}

	resp, err := client.Get("http://environment/")
	if err != nil {
		t.Fatal(err)
	}
	// Shutdown returns once the server has closed every stream, so the
	// response below is read after the close and not before it.
	if err := within(t, "the server to finish", result(func() error { return server.Shutdown(context.Background()) })); err != nil {
		t.Fatal(err)
	}
	if err := within(t, "Serve", served); !errors.Is(err, http.ErrServerClosed) {
		t.Errorf("Serve returned %v", err)
	}
	got, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil || !bytes.Equal(got, body) {
		t.Errorf("read %d bytes, %v; want %d", len(got), err, len(body))
	}

	again := &http.Server{Handler: server.Handler}
	defer again.Close()
	go again.Serve(link.Streams(environment))
	if resp, err = client.Get("http://environment/"); err != nil {
		t.Fatalf("after the first server's Shutdown: %v", err)
	}
	resp.Body.Close()
}

// an environment takes a hundred streams at once. far more exchanges than
// that go through one after another, finished and abandoned alike, which they
// could not if any stream were left half open.
func TestExchangesGiveTheirStreamsBack(t *testing.T) {
	environment, central := linktest.Listen(t).Connect(t)
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/abandoned" {
			w.Write(nil)
			w.(http.Flusher).Flush()
			<-r.Context().Done()
			return
		}
		fmt.Fprint(w, "ok")
	})}
	defer server.Close()
	go server.Serve(link.Streams(environment))
	client := &http.Client{Transport: link.Transport(central)}
	ctx, cancel := context.WithTimeout(context.Background(), 3*linktest.Wait)
	defer cancel()
	for i := range 300 {
		path := "/"
		if i%2 == 1 {
			path = "/abandoned"
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://environment"+path, nil)
		if err != nil {
			t.Fatal(err)
		}
		resp, err := client.Do(req)
		if err != nil {
			t.Fatalf("exchange %d: %v", i, err)
		}
		if path == "/" {
			if got, err := io.ReadAll(resp.Body); err != nil || string(got) != "ok" {
				t.Fatalf("exchange %d: %q, %v", i, got, err)
			}
		}
		resp.Body.Close()
	}
}

// an environment connects only to the name it was given, vouched for by a
// root it trusts, and central never sees the attempt as a connection.
func TestConnectVerifiesCentral(t *testing.T) {
	central := linktest.Listen(t)
	ctx, cancel := context.WithTimeout(context.Background(), linktest.Wait)
	defer cancel()

	wrongName := central.Trust.Clone()
	wrongName.ServerName = "elsewhere.test"
	var hostname x509.HostnameError
	if _, err := link.Connect(ctx, central.Addr().String(), wrongName); !errors.As(err, &hostname) {
		t.Errorf("a wrong name: %v, want it refused for the name", err)
	}
	var unknown x509.UnknownAuthorityError
	if _, err := link.Connect(ctx, central.Addr().String(), &tls.Config{ServerName: linktest.ServerName, RootCAs: x509.NewCertPool()}); !errors.As(err, &unknown) {
		t.Errorf("an unknown root: %v, want it refused for the authority", err)
	}
	// the first connection accepted is the one good one: the two refused
	// would have been ahead of it.
	environment, accepted := central.Connect(t)
	if environment.LocalAddr().(*net.UDPAddr).Port != accepted.RemoteAddr().(*net.UDPAddr).Port {
		t.Error("central accepted a connection the environment had refused")
	}
}

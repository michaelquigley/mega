package main

import (
	"context"
	"net"
	"net/http"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/enrollment"
	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
)

// listening is a central that lets every machine in and follows its event
// stream, as central does: once the stream says shutdown_finished and ends,
// it ends the connection. it counts the connections, and says on heard when
// it has the last word and the end.
type listening struct {
	address     string
	connections atomic.Int32
	following   chan struct{}
	heard       chan struct{}
}

func listen(t *testing.T) *listening {
	t.Helper()
	at := linktest.Listen(t)
	centralRoots = at.Trust.RootCAs
	l := &listening{address: at.Address(), following: make(chan struct{}, 4), heard: make(chan struct{}, 4)}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		for {
			conn, err := at.Accept(ctx)
			if err != nil {
				return
			}
			l.connections.Add(1)
			go func() {
				defer conn.CloseWithError(0, "")
				_, answer, err := link.Hear(ctx, conn)
				if err != nil || answer(&link.Reply{Version: link.Version}) != nil {
					return
				}
				dialer := websocket.Dialer{NetDialContext: func(ctx context.Context, _, _ string) (net.Conn, error) { return link.Open(ctx, conn) }}
				socket, _, err := dialer.DialContext(ctx, "ws://environment/api/stream", nil)
				if err != nil {
					return
				}
				defer socket.Close()
				l.following <- struct{}{}
				last := false
				for {
					_, data, err := socket.ReadMessage()
					if err != nil {
						break
					}
					frame := &struct{ ShutdownFinished bool }{}
					if dd.BindJSON(frame, data) == nil && frame.ShutdownFinished {
						last = true
					}
				}
				if last {
					l.heard <- struct{}{}
				}
			}()
		}
	}()
	t.Cleanup(func() {
		cancel()
		<-done
		centralRoots = nil
	})
	return l
}

// enrolledAt is a scratch config whose machine is enrolled at central.
func enrolledAt(t *testing.T, central string) *config.Config {
	t.Helper()
	cfg := scratchConfig(t, freePort(t), t.TempDir())
	e := &enrollment.Enrollment{Version: 1, Central: central, Environment: "e1", Credential: "a credential"}
	if err := e.Save(cfg.EnrollmentPath()); err != nil {
		t.Fatal(err)
	}
	return cfg
}

// the stop serve and the daemon share keeps the connection to central and
// makes no other, and is done once central, having heard the last word and
// the end of the stream, ends the connection. the data directory is let go
// after that.
func TestTheStopWaitsForCentralToHearIt(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	central := listen(t)
	cfg := enrolledAt(t, central.address)
	inst, err := start(cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer inst.listener.Close()
	select {
	case <-central.following:
	case <-time.After(linktest.Wait):
		t.Fatal("central never followed the machine")
	}
	began := time.Now()
	_, drained := inst.stop()
	drained()
	if took := time.Since(began); took > 2*time.Second {
		t.Errorf("the stop took %s", took)
	}
	select {
	case <-central.heard:
	default:
		t.Error("the stop was done before central heard its last word")
	}
	inst.release()
	time.Sleep(100 * time.Millisecond)
	if n := central.connections.Load(); n != 1 {
		t.Errorf("the machine connected %d times", n)
	}
	// the data directory is free.
	next, err := start(scratchConfig(t, freePort(t), cfg.Data))
	if err != nil {
		t.Fatalf("after the stop: %v", err)
	}
	next.stop()
	next.release()
	next.listener.Close()
}

// with central out of reach, the stop waits for nothing.
func TestTheStopDoesNotWaitForAnAbsentCentral(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	at := linktest.Listen(t)
	centralRoots = at.Trust.RootCAs
	t.Cleanup(func() { centralRoots = nil })
	address := at.Address()
	at.Listener.Close()
	inst, err := start(enrolledAt(t, address))
	if err != nil {
		t.Fatal(err)
	}
	defer inst.listener.Close()
	began := time.Now()
	deadline, drained := inst.stop()
	if err := inst.server.Shutdown(deadline); err != nil && err != http.ErrServerClosed {
		t.Errorf("the local server: %v", err)
	}
	drained()
	inst.release()
	if took := time.Since(began); took > 2*time.Second {
		t.Errorf("the stop waited %s for an absent central", took)
	}
}

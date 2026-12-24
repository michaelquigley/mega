package central

import (
	"context"
	"sync"
	"time"

	"github.com/michaelquigley/df/dl"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/link"
)

// lingerTime is how long central leaves a connection it has nothing more to
// say on for the environment to close. closing it here could take the answer
// with it.
const lingerTime = 10 * time.Second

// ServeEnvironments takes environments' connections until ctx ends, then
// closes every one and returns. what it sees of them meanwhile is sampled
// (activity.go).
func (s *Server) ServeEnvironments(ctx context.Context, listener *quic.Listener) {
	defer s.environments.observing(ctx)()
	var met sync.WaitGroup
	defer met.Wait()
	defer listener.Close()
	for {
		conn, err := listener.Accept(ctx)
		if err != nil {
			if ctx.Err() == nil {
				dl.Errorf("central has stopped taking environments' connections: %v", err)
			}
			return
		}
		met.Go(func() {
			defer conn.CloseWithError(0, "")
			s.meet(ctx, conn)
		})
	}
}

// meet answers what one connection opens with, and holds it for as long as
// it is an enrolled machine's link.
func (s *Server) meet(ctx context.Context, conn *quic.Conn) {
	hello, answer, err := link.Hear(ctx, conn)
	if err != nil {
		dl.Debugf("a connection from '%s' said nothing central could read: %v", conn.RemoteAddr(), err)
		return
	}
	reply := &link.Reply{Version: s.protocol}
	switch {
	case hello.Version != s.protocol:
		// nothing else happens for a peer of another version: an unused token
		// stays good, and an enrollment stands.
		dl.Warnf("a machine at '%s' speaks protocol %d and central speaks %d, so it was turned away", conn.RemoteAddr(), hello.Version, s.protocol)
		s.environments.turnAway(hello.Environment, hello.Credential, hello.Version)

	case hello.Token != "":
		enrolled, credential, ok, err := s.environments.enroll(hello.Token)
		if err != nil {
			dl.Errorf("enrolling a machine: %v", err)
			return
		}
		if ok {
			dl.Infof("enrolled '%s', environment '%s'", enrolled.Name, enrolled.ID)
			reply.Environment, reply.Name, reply.Credential = enrolled.ID, enrolled.Name, credential
		} else {
			dl.Warnf("a machine at '%s' offered a token that is unknown, used or expired", conn.RemoteAddr())
			reply.Refused = true
		}

	default:
		enrolled, ok := s.environments.attach(hello.Environment, hello.Credential, conn)
		if !ok {
			dl.Warnf("a machine at '%s' offered an enrollment central does not know", conn.RemoteAddr())
			reply.Refused = true
			break
		}
		defer func() {
			s.environments.detach(enrolled.ID, conn)
			dl.Infof("environment '%s' disconnected: %v", enrolled.ID, context.Cause(conn.Context()))
		}()
		if err := answer(reply); err != nil {
			dl.Warnf("answering environment '%s': %v", enrolled.ID, err)
			return
		}
		dl.Infof("environment '%s' connected from '%s'", enrolled.ID, conn.RemoteAddr())
		ctx, cancel := context.WithCancel(ctx)
		defer cancel()
		defer context.AfterFunc(conn.Context(), cancel)()
		s.follow(ctx, enrolled.ID, conn)
		return
	}
	if err := answer(reply); err != nil {
		dl.Warnf("answering a machine at '%s': %v", conn.RemoteAddr(), err)
		return
	}
	select {
	case <-conn.Context().Done():
	case <-time.After(lingerTime):
	case <-ctx.Done():
	}
}

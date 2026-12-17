package central

import (
	"net/http"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/service"
)

// sessionFrame is the first message on every stream: the id of the session
// the socket was let in under, and this run of central. a page acts on
// nothing until the session is its own.
type sessionFrame struct {
	Session string
	Run     string
}

// changedFrame tells a page to read central's state again.
type changedFrame struct {
	StateChanged bool
}

var changed = &changedFrame{StateChanged: true}

// ownedFrame is a machine's own update, or that it is no longer live. both
// carry the generation it was in, or is in from now (machine.generation).
type ownedFrame struct {
	service.Update
	Owner      string
	Generation int64
	Withdrawn  bool `dd:",+omitempty"`
}

type heartbeatFrame struct {
	Heartbeat time.Time
}

// stream is one page's socket, open until the page goes, its session ends or
// the session runs out.
func (s *Server) stream(w http.ResponseWriter, r *http.Request, session Session) {
	conn, err := s.upgrader.Upgrade(w, r, nil)
	if err != nil {
		dl.Debugf("upgrading stream: %v", err)
		return
	}
	defer conn.Close()
	s.upgraded()
	// the session may have ended since the cookie was checked; then the
	// socket closes with nothing said.
	frames, ok := s.sessions.register(conn, session)
	if !ok {
		return
	}
	defer s.sessions.unregister(conn)
	if !writeFrame(conn, &sessionFrame{Session: session.ID, Run: s.run}) {
		return
	}

	// reading is what processes pong and close frames.
	readWait := s.heartbeat * heartbeatsPerRead
	conn.SetReadLimit(streamReadLimit)
	conn.SetReadDeadline(time.Now().Add(readWait))
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(readWait))
	})
	gone := make(chan struct{})
	go func() {
		defer close(gone)
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}()

	expired := time.NewTimer(session.Expires.Sub(s.sessions.now()))
	defer expired.Stop()
	ticker := time.NewTicker(s.heartbeat)
	defer ticker.Stop()
	for {
		select {
		case <-gone:
			return
		case <-expired.C:
			return
		case frame := <-frames:
			if !writeFrame(conn, frame) {
				return
			}
		case now := <-ticker.C:
			if err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(streamWriteWait)); err != nil {
				return
			}
			if !writeFrame(conn, &heartbeatFrame{Heartbeat: now.UTC()}) {
				return
			}
		}
	}
}

func writeFrame(conn *websocket.Conn, frame any) bool {
	data, err := dd.UnbindJSONL(frame)
	if err != nil {
		dl.Errorf("encoding stream frame: %v", err)
		return false
	}
	conn.SetWriteDeadline(time.Now().Add(streamWriteWait))
	if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
		dl.Debugf("writing stream frame: %v", err)
		return false
	}
	return true
}

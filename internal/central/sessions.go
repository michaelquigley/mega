package central

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"slices"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/mega/internal/registry"
)

const (
	// sessionLength is how long a sign-in lasts, however much it is used.
	sessionLength = 7 * 24 * time.Hour
	// after maxFailures refused sign-ins within failureWindow, every attempt
	// is refused until the oldest of them has aged out. it counts them all
	// together: behind a proxy there is no address to trust, and there is one
	// account. a browser already signed in is not affected.
	maxFailures   = 10
	failureWindow = time.Minute
)

var (
	errBadSignIn = errors.New("the username or the password is wrong")
	errTooMany   = errors.New("too many failed sign-ins; try again in a minute")
)

// sessions is who is signed in, and the sockets each sign-in holds open.
type sessions struct {
	// attempt is held through one sign-in attempt, so password hashes run
	// one at a time. failures is when the recent refused ones were.
	attempt  sync.Mutex
	failures []time.Time

	// mu covers the record's sessions and the sockets together: a socket is
	// registered only while its session stands, and ending a session takes
	// every socket registered under it. nothing is written to a socket under
	// it.
	mu      sync.Mutex
	store   *Store
	sockets map[*websocket.Conn]socket
	now     func() time.Time
}

// socket is one open stream: the id of the session it is under, and the
// frames its page has yet to be sent.
type socket struct {
	session string
	frames  chan any
}

// frameBuffer bounds how far a page may fall behind before it is let go, as
// the service bounds its own subscribers.
const frameBuffer = 256

// signIn checks a login and starts a session, returning the secret for the
// browser's cookie. the session the browser already presented, if any, is
// ended: one browser holds one.
func (s *sessions) signIn(username, password, presented string) (Session, string, error) {
	s.attempt.Lock()
	defer s.attempt.Unlock()
	s.failures = slices.DeleteFunc(s.failures, func(at time.Time) bool { return s.now().Sub(at) >= failureWindow })
	if len(s.failures) >= maxFailures {
		return Session{}, "", errTooMany
	}
	account := s.store.Account()
	if !account.matches(username, password) {
		s.failures = append(s.failures, s.now())
		return Session{}, "", errBadSignIn
	}
	s.failures = nil

	secret, err := newSecret()
	if err != nil {
		return Session{}, "", err
	}
	session := Session{ID: registry.NewID(), Digest: digestOf(secret), Expires: s.now().Add(sessionLength).UTC().Truncate(time.Second)}
	if err := s.change(digestOf(presented), &session); err != nil {
		return Session{}, "", err
	}
	return session, secret, nil
}

// signOut ends the session and closes its sockets.
func (s *sessions) signOut(session Session) error {
	return s.change(session.Digest, nil)
}

// change ends the session with the digest ended, if there is one, and adds
// added, if it is given, in one write that also drops every expired session.
// the ended session's sockets are closed once the lock is let go.
func (s *sessions) change(ended string, added *Session) error {
	s.mu.Lock()
	var endedID string
	err := s.store.Update(func(d *Document) {
		d.Sessions = slices.DeleteFunc(d.Sessions, func(held Session) bool {
			if held.Digest == ended {
				endedID = held.ID
				return true
			}
			return !s.now().Before(held.Expires)
		})
		if added != nil {
			d.Sessions = append(d.Sessions, *added)
		}
	})
	if err != nil {
		s.mu.Unlock()
		return err
	}
	var closing []*websocket.Conn
	for conn, held := range s.sockets {
		if held.session == endedID {
			closing = append(closing, conn)
			delete(s.sockets, conn)
		}
	}
	s.mu.Unlock()
	for _, conn := range closing {
		conn.Close()
	}
	return nil
}

// find is the session a cookie's secret belongs to, while it stands.
func (s *sessions) find(secret string) (Session, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.standing(digestOf(secret))
}

// standing is the unexpired session with digest. mu is held.
func (s *sessions) standing(digest string) (Session, bool) {
	for _, held := range s.store.Document().Sessions {
		if held.Digest == digest && s.now().Before(held.Expires) {
			return held, true
		}
	}
	return Session{}, false
}

// register puts an upgraded socket under its session and returns the frames
// to send on it, or reports that the session ended since the request was
// let in.
func (s *sessions) register(conn *websocket.Conn, session Session) (<-chan any, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.standing(session.Digest); !ok {
		return nil, false
	}
	frames := make(chan any, frameBuffer)
	s.sockets[conn] = socket{session: session.ID, frames: frames}
	return frames, true
}

// publish queues a frame for every open page and waits on none: a page too
// far behind to take it loses its socket, and reads again on its next one.
func (s *sessions) publish(frame any) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for conn, held := range s.sockets {
		select {
		case held.frames <- frame:
		default:
			delete(s.sockets, conn)
			conn.Close()
		}
	}
}

func (s *sessions) unregister(conn *websocket.Conn) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sockets, conn)
}

func digestOf(secret string) string {
	sum := sha256.Sum256([]byte(secret))
	return hex.EncodeToString(sum[:])
}

// csrfToken is what a signed-in page sends with every change it asks for. it
// is made from the cookie's secret, which page script cannot read, so it
// belongs to that session and needs no storing.
func csrfToken(secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte("mega csrf"))
	return hex.EncodeToString(mac.Sum(nil))
}

package central

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/registry"
)

const (
	// tokenLength is how long an enrollment token can be used.
	tokenLength = 10 * time.Minute
	// maxName bounds an environment's name, in characters.
	maxName = 64
)

var (
	errBadName       = fmt.Errorf("a name is 1 to %d characters, none a control character", maxName)
	errNoEnvironment = errors.New("there is no such environment; it may have been revoked")
)

// nameTaken is a name another environment has, or is waiting to join under.
type nameTaken string

func (n nameTaken) Error() string {
	return fmt.Sprintf("there is already an environment named '%s'", string(n))
}

// environments is who is enrolled, who may enroll, and which of them are
// connected now.
type environments struct {
	// mu covers the record's environments and everything below together, so a
	// connection is held only for a machine enrolled at that moment, and a
	// name is given once. nothing is sent or closed under it.
	mu    sync.Mutex
	store *Store
	// tokens are the ones issued and not used, by their digests. a restart
	// forgets them.
	tokens map[string]invitation
	// links are the connections in use, by environment id, one each.
	links map[string]*quic.Conn
	// mismatched is the protocol an enrolled machine was last turned away
	// for, until one it is let in with.
	mismatched map[string]int

	now func() time.Time
	// announce tells open pages to read again. it is called without mu.
	announce func()
}

// invitation is what one unused token allows: a machine to join as id. the id
// is minted with the token so that the page that asked can tell its own
// machine from any other that comes to have the name.
type invitation struct {
	id      string
	name    string
	expires time.Time
}

// invite issues a token for a machine to enroll with, reserving the name for
// it. asking again for a name still reserved replaces its token, so one
// lost with the page that showed it holds nothing up.
func (e *environments) invite(name string) (invited invitation, token string, err error) {
	if name, err = environmentName(name); err != nil {
		return invitation{}, "", err
	}
	if token, err = newSecret(); err != nil {
		return invitation{}, "", err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	for _, held := range e.store.Document().Environments {
		if strings.EqualFold(held.Name, name) {
			return invitation{}, "", nameTaken(held.Name)
		}
	}
	for digest, held := range e.tokens {
		if strings.EqualFold(held.name, name) || !e.now().Before(held.expires) {
			delete(e.tokens, digest)
		}
	}
	invited = invitation{id: registry.NewID(), name: name, expires: e.now().Add(tokenLength)}
	e.tokens[digestOf(token)] = invited
	return invited, token, nil
}

// enroll uses a token up and records the machine, returning the credential
// it will connect with. false is a token that is unknown, used or expired.
func (e *environments) enroll(token string) (enrolled Environment, credential string, ok bool, err error) {
	if credential, err = newSecret(); err != nil {
		return Environment{}, "", false, err
	}
	e.mu.Lock()
	digest := digestOf(token)
	invited, ok := e.tokens[digest]
	delete(e.tokens, digest)
	if !ok || !e.now().Before(invited.expires) {
		e.mu.Unlock()
		return Environment{}, "", false, nil
	}
	enrolled = Environment{ID: invited.id, Name: invited.name, Digest: digestOf(credential)}
	err = e.store.Update(func(d *Document) { d.Environments = append(d.Environments, enrolled) })
	e.mu.Unlock()
	if err != nil {
		return Environment{}, "", false, err
	}
	e.announce()
	return enrolled, credential, true, nil
}

// rename changes what a machine is called and nothing else about it.
func (e *environments) rename(id, name string) error {
	name, err := environmentName(name)
	if err != nil {
		return err
	}
	e.mu.Lock()
	i := -1
	for j, held := range e.store.Document().Environments {
		if held.ID == id {
			i = j
		} else if strings.EqualFold(held.Name, name) {
			e.mu.Unlock()
			return nameTaken(held.Name)
		}
	}
	for _, held := range e.tokens {
		if strings.EqualFold(held.name, name) && e.now().Before(held.expires) {
			e.mu.Unlock()
			return nameTaken(held.name)
		}
	}
	if i < 0 {
		e.mu.Unlock()
		return errNoEnvironment
	}
	err = e.store.Update(func(d *Document) { d.Environments[i].Name = name })
	e.mu.Unlock()
	if err != nil {
		return err
	}
	e.announce()
	return nil
}

// revoke forgets a machine, connected or not. its credential is no good from
// then on.
func (e *environments) revoke(id string) error {
	e.mu.Lock()
	if _, ok := e.enrolled(id); !ok {
		e.mu.Unlock()
		return errNoEnvironment
	}
	err := e.store.Update(func(d *Document) {
		d.Environments = slices.DeleteFunc(d.Environments, func(held Environment) bool { return held.ID == id })
	})
	if err != nil {
		e.mu.Unlock()
		return err
	}
	conn := e.links[id]
	delete(e.links, id)
	delete(e.mismatched, id)
	e.mu.Unlock()
	if conn != nil {
		conn.CloseWithError(0, "revoked")
	}
	e.announce()
	return nil
}

// attach makes conn the machine's connection, in place of any other, if the
// credential is the one it was given.
func (e *environments) attach(id, credential string, conn *quic.Conn) (Environment, bool) {
	e.mu.Lock()
	enrolled, ok := e.authentic(id, credential)
	if !ok {
		e.mu.Unlock()
		return Environment{}, false
	}
	replaced := e.links[id]
	e.links[id] = conn
	delete(e.mismatched, id)
	e.mu.Unlock()
	if replaced != nil {
		replaced.CloseWithError(0, "replaced by a newer connection")
	}
	e.announce()
	return enrolled, true
}

// detach lets a connection that ended go, unless another took its place.
func (e *environments) detach(id string, conn *quic.Conn) {
	e.mu.Lock()
	current := e.links[id] == conn
	if current {
		delete(e.links, id)
	}
	e.mu.Unlock()
	if current {
		e.announce()
	}
}

// turnAway notes the protocol a machine was refused for, where it can show
// it is the one enrolled.
func (e *environments) turnAway(id, credential string, protocol int) {
	e.mu.Lock()
	_, ok := e.authentic(id, credential)
	news := ok && e.mismatched[id] != protocol
	if news {
		e.mismatched[id] = protocol
	}
	e.mu.Unlock()
	if news {
		e.announce()
	}
}

// enrolled is the machine with this id. mu is held.
func (e *environments) enrolled(id string) (Environment, bool) {
	held := e.store.Document().Environments
	i := slices.IndexFunc(held, func(held Environment) bool { return held.ID == id })
	if i < 0 {
		return Environment{}, false
	}
	return held[i], true
}

// authentic is enrolled for one that holds the machine's credential. mu is
// held.
func (e *environments) authentic(id, credential string) (Environment, bool) {
	enrolled, ok := e.enrolled(id)
	if !ok || subtle.ConstantTimeCompare([]byte(enrolled.Digest), []byte(digestOf(credential))) != 1 {
		return Environment{}, false
	}
	return enrolled, true
}

// environmentView is a machine as the Environments page shows it. Connected
// is the link alone: it does not say that central knows the machine's state.
type environmentView struct {
	ID        string
	Name      string
	Connected bool
	// Mismatched is the protocol the machine speaks, when that has kept it
	// out.
	Mismatched int `dd:",+omitempty"`
}

func (e *environments) view() []*environmentView {
	e.mu.Lock()
	defer e.mu.Unlock()
	views := []*environmentView{}
	for _, held := range e.store.Document().Environments {
		view := &environmentView{ID: held.ID, Name: held.Name, Connected: e.links[held.ID] != nil}
		if !view.Connected {
			view.Mismatched = e.mismatched[held.ID]
		}
		views = append(views, view)
	}
	return views
}

func environmentName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > maxName || strings.ContainsFunc(name, unicode.IsControl) {
		return "", errBadName
	}
	return name, nil
}

// newSecret is 32 random bytes, in hex.
func newSecret() (string, error) {
	random := make([]byte, 32)
	if _, err := rand.Read(random); err != nil {
		return "", fmt.Errorf("reading random bytes: %w", err)
	}
	return hex.EncodeToString(random), nil
}

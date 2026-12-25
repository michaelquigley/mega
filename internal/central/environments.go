package central

import (
	"context"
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
	"github.com/michaelquigley/mega/internal/server"
	"github.com/michaelquigley/mega/internal/service"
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

// notLive is the name of a machine central cannot ask anything now.
type notLive string

func (n notLive) Error() string {
	return fmt.Sprintf("'%s' is not live; central knows only what it last reported", string(n))
}

// environments is who is enrolled, who may enroll, and what each enrolled
// machine last reported.
type environments struct {
	// mu covers the record's environments and everything below together, so a
	// connection is held only for a machine enrolled at that moment, and a
	// name is given once. no network is waited on under it. what pages are
	// told of a machine is queued for them under it, in the order it happened.
	mu    sync.Mutex
	store *Store
	// tokens are the ones issued and not used, by their digests. a restart
	// forgets them.
	tokens map[string]invitation
	// machines are what is known of the enrolled ones since central started,
	// by environment id.
	machines map[string]*machine
	// began and slot place the newest observation (activity.go): slot counts
	// the intervals since began.
	began time.Time
	slot  int64

	now func() time.Time
	// stats is what a connection has carried so far. a test gives its own.
	stats func(*quic.Conn) quic.ConnectionStats
	// publish queues a frame for every open page, and waits on none.
	publish func(frame any)
}

// machine is one enrolled environment as central knows it now.
type machine struct {
	// conn is its connection, nil while it has none, and attached when central
	// accepted it.
	conn     *quic.Conn
	attached time.Time
	// mismatched is the protocol it was last turned away for, until one it is
	// let in with.
	mismatched int
	// live is that its event stream is open and report is current: all that
	// lets it be asked anything, or lets a conversation there need the
	// operator.
	live bool
	// ready ends as the machine stops being live: an action waiting to go to
	// it stops waiting then.
	ready   context.Context
	unready context.CancelFunc
	// generation tells what was seen of it before a break from what came
	// after. it advances as an event stream opens and as the machine stops
	// being live. so within one it can only become live: whatever says it is
	// not live is older than what says it is.
	generation int64
	// report is the last one, nil until the first, with central's ids. it is
	// replaced whole and never changed. reportedAt keeps its monotonic part,
	// for the machine's uptime (activity.go).
	report     *server.StateView
	reportedAt time.Time
	// reads counts the reads of its state begun, waiting is what waits for
	// one begun after a moment (register.go), and wake asks its follow for a
	// read.
	reads   int64
	waiting []awaited
	wake    chan struct{}
	// halt is a shutdown central has sent it, while its outcome is open
	// (shutdown.go). fresh is the last read begun before it was sent: a
	// report from that or an earlier read never makes the machine live again.
	halt  *halt
	fresh int64
	// output is which conversations had output since the last observation, by
	// central's ids. base is what the next one is measured against, nil
	// unless the machine has been live since the last one, and samples is the
	// history, oldest first (activity.go).
	output  map[string]bool
	base    *linkBase
	samples []*sample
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
	e.publish(changed)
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
	e.publish(changed)
	return nil
}

// revoke forgets a machine, connected or not, with its projects' places in
// central's workspaces and their stars. its credential is no good from then
// on.
func (e *environments) revoke(id string) error {
	e.mu.Lock()
	if _, ok := e.enrolled(id); !ok {
		e.mu.Unlock()
		return errNoEnvironment
	}
	err := e.store.Update(func(d *Document) {
		d.Environments = slices.DeleteFunc(d.Environments, func(held Environment) bool { return held.ID == id })
		forget(d, ownedBy(id))
	})
	if err != nil {
		e.mu.Unlock()
		return err
	}
	held := e.machines[id]
	if held != nil && held.live {
		held.unready()
	}
	if held != nil {
		held.endHalt()
	}
	delete(e.machines, id)
	e.publish(changed)
	e.mu.Unlock()
	if held != nil && held.conn != nil {
		held.conn.CloseWithError(0, "revoked")
	}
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
	m := e.machine(id)
	replaced := m.conn
	m.conn, m.attached, m.mismatched = conn, e.now(), 0
	m.endHalt()
	e.withdraw(id, m)
	e.publish(changed)
	e.mu.Unlock()
	if replaced != nil {
		replaced.CloseWithError(0, "replaced by a newer connection")
	}
	return enrolled, true
}

// detach lets a connection that ended go, unless another took its place.
func (e *environments) detach(id string, conn *quic.Conn) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if m := e.on(id, conn); m != nil {
		m.conn, m.attached = nil, time.Time{}
		m.endHalt()
		e.withdraw(id, m)
		e.publish(changed)
	}
}

// opened begins a generation with a new event stream, before anything on it
// is relayed.
func (e *environments) opened(id string, conn *quic.Conn) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if m := e.on(id, conn); m != nil {
		m.generation++
	}
}

// lost is an event stream that ended or a report that could not be read.
func (e *environments) lost(id string, conn *quic.Conn) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if m := e.on(id, conn); m != nil {
		e.withdraw(id, m)
	}
}

// reported takes a machine's report, from the read numbered read, and makes
// it live. one the machine has told of a change since is not enough for
// that: it could bring back a request that has just been answered. a project
// the report no longer names is gone from central's workspaces and stars
// too, and whatever waited for a read begun before this one has it.
func (e *environments) reported(id string, conn *quic.Conn, report *server.StateView, overtaken bool, read int64) {
	e.mu.Lock()
	defer e.mu.Unlock()
	m := e.on(id, conn)
	if m == nil || m.halt != nil || read <= m.fresh || overtaken && !m.live {
		return
	}
	if !m.live {
		m.ready, m.unready = context.WithCancel(context.Background())
	}
	m.report, m.reportedAt, m.live = report, e.now(), true
	e.prune(id, report)
	m.waiting = slices.DeleteFunc(m.waiting, func(w awaited) bool {
		if w.after < read {
			close(w.done)
			return true
		}
		return false
	})
	e.publish(changed)
}

// relay passes on what a machine's event stream said, as that machine's.
func (e *environments) relay(id string, conn *quic.Conn, update service.Update) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if m := e.on(id, conn); m != nil {
		if update.ConversationID != "" {
			update.ConversationID = qualify(id, update.ConversationID)
			if isOutput(update) {
				if m.output == nil {
					m.output = map[string]bool{}
				}
				m.output[update.ConversationID] = true
			}
		}
		e.publish(&ownedFrame{Update: update, Owner: id, Generation: m.generation})
	}
}

// live is the connection to ask a machine something on.
func (e *environments) live(id string) (*quic.Conn, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	enrolled, ok := e.enrolled(id)
	if !ok {
		return nil, errNoEnvironment
	}
	if m := e.machines[id]; m != nil && m.live {
		return m.conn, nil
	}
	return nil, notLive(enrolled.Name)
}

// ready is the connection an action asked from a view at generation may go
// on, and what ends as the machine stops being live.
func (e *environments) ready(id string, generation int64) (*quic.Conn, context.Context, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	m, err := e.current(id, generation)
	if err != nil {
		return nil, nil, err
	}
	return m.conn, m.ready, nil
}

// dispatching decides, as an action's first byte goes, that it goes: the
// machine is still live at generation, on conn. it is the same lock that
// withdraws a machine, so the two are never at once. a shutdown (h) that
// goes withdraws the machine in the same step, so nothing else follows it
// there.
func (e *environments) dispatching(id string, conn *quic.Conn, generation int64, h *halt) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	m, err := e.current(id, generation)
	if err == nil && m.conn != conn {
		err = errStale
	}
	if err == nil && h != nil {
		m.halt, m.fresh = h, m.reads
		e.withdraw(id, m)
	}
	return err
}

// refusal is why an action that was not sent was not.
func (e *environments) refusal(id string, generation int64) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if _, err := e.current(id, generation); err != nil {
		return err
	}
	return errNoStream
}

// errNoStream is a live machine that no stream could be opened to.
var errNoStream = errors.New("the machine could not be reached; nothing was sent")

// current is the machine an action from a view at generation may go to. mu
// is held.
func (e *environments) current(id string, generation int64) (*machine, error) {
	enrolled, ok := e.enrolled(id)
	if !ok {
		return nil, errNoEnvironment
	}
	m := e.machines[id]
	if m == nil || !m.live {
		return nil, notLive(enrolled.Name)
	}
	if m.generation != generation {
		return nil, errStale
	}
	return m, nil
}

// withdraw ends a machine's being live, keeping its report as the last known.
// mu is held.
func (e *environments) withdraw(id string, m *machine) {
	if m.live {
		m.live = false
		m.base = nil
		m.unready()
		m.waiting = nil
		m.generation++
		e.publish(&ownedFrame{Update: service.Update{StateChanged: true}, Owner: id, Generation: m.generation, Withdrawn: true})
	}
}

// machine is what is held of an enrolled machine, from now if nothing was. mu
// is held.
func (e *environments) machine(id string) *machine {
	if e.machines[id] == nil {
		e.machines[id] = &machine{wake: make(chan struct{}, 1)}
	}
	return e.machines[id]
}

// on is the machine whose connection conn still is, or nil: one revoked or
// connected again since has no more to do with it. mu is held.
func (e *environments) on(id string, conn *quic.Conn) *machine {
	if m := e.machines[id]; m != nil && m.conn == conn {
		return m
	}
	return nil
}

// turnAway notes the protocol a machine was refused for, where it can show
// it is the one enrolled.
func (e *environments) turnAway(id, credential string, protocol int) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if _, ok := e.authentic(id, credential); !ok {
		return
	}
	if m := e.machine(id); m.mismatched != protocol {
		m.mismatched = protocol
		e.publish(changed)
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

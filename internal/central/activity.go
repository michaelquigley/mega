package central

import (
	"context"
	"math"
	"net/http"
	"slices"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/service"
)

// central keeps a short history of what it has seen of each machine: which
// conversations were working or waiting, and what the link to it carried. it
// is made from the reports, the frames and the connection central already
// has, on central's own clock, and nothing is asked of a machine for it.

const (
	// activityInterval is how long one sample covers, and activityWindow how
	// many of them the history goes back.
	activityInterval = 2 * time.Second
	activityWindow   = 150
)

// what a conversation adds to a sample: at most one of these.
type contributionKind int

const (
	quietWork contributionKind = iota
	workWithOutput
	waiting
)

type contribution struct {
	conversation string
	project      string
	kind         contributionKind
}

// sample is what was seen of a machine over the interval that ended at slot.
// there is one only where the machine stayed live from the observation before
// to this one, so an interval with none is a gap. it is never changed.
type sample struct {
	slot       int64
	generation int64
	// received and sent are bytes a second, into central and out of it.
	received, sent int64
	roundTrip      time.Duration
	contributions  []contribution
}

// linkBase is what a machine's connection had carried at an observation, for
// the next one to be measured against.
type linkBase struct {
	at             time.Time
	received, sent uint64
}

// observing starts the sampler, and returns what stops it and waits for it.
func (e *environments) observing(ctx context.Context) func() {
	e.mu.Lock()
	e.began, e.slot = e.now(), 0
	e.mu.Unlock()
	ctx, cancel := context.WithCancel(ctx)
	done := make(chan struct{})
	go func() {
		defer close(done)
		ticker := time.NewTicker(activityInterval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				e.observe()
			}
		}
	}()
	return func() {
		cancel()
		<-done
	}
}

// observe takes the sample due now. the clock says which it is: a second wake
// in one interval changes nothing, and after a missed one every machine
// starts from a new base.
func (e *environments) observe() {
	e.mu.Lock()
	defer e.mu.Unlock()
	now := e.now()
	slot := int64(now.Sub(e.began) / activityInterval)
	if slot <= e.slot {
		return
	}
	missed := slot > e.slot+1
	e.slot = slot
	for _, m := range e.machines {
		if missed {
			m.base = nil
		}
		for len(m.samples) > 0 && m.samples[0].slot <= slot-activityWindow {
			m.samples = m.samples[1:]
		}
		output := m.output
		m.output = nil
		if !m.live {
			continue
		}
		stats, base := e.stats(m.conn), m.base
		m.base = &linkBase{at: now, received: stats.BytesReceived, sent: stats.BytesSent}
		if base == nil {
			continue
		}
		perSecond := func(before, after uint64) int64 {
			return int64(math.Round(float64(after-before) / now.Sub(base.at).Seconds()))
		}
		m.samples = append(m.samples, &sample{
			slot:          slot,
			generation:    m.generation,
			received:      perSecond(base.received, stats.BytesReceived),
			sent:          perSecond(base.sent, stats.BytesSent),
			roundTrip:     stats.SmoothedRTT,
			contributions: m.contributions(output),
		})
	}
}

// contributions is what each conversation in the report adds, given those
// that had output since the last observation.
func (m *machine) contributions(output map[string]bool) []contribution {
	var all []contribution
	for _, c := range m.report.Conversations {
		if !c.ArchivedAt.IsZero() || c.State == model.RuntimeUnsupervised {
			continue
		}
		var kind contributionKind
		switch {
		case len(c.Pending) > 0:
			kind = waiting
		case output[c.ID]:
			kind = workWithOutput
		case c.TurnActive || len(c.Background) > 0:
			kind = quietWork
		default:
			continue
		}
		all = append(all, contribution{conversation: c.ID, project: c.ProjectID, kind: kind})
	}
	return all
}

// isOutput is whether an update shows an agent producing something: text, or
// a tool call or its result.
func isOutput(update service.Update) bool {
	if update.Delta != "" {
		return true
	}
	if update.Event == nil {
		return false
	}
	switch update.Event.Kind {
	case model.EventAssistant, model.EventToolUse, model.EventToolResult:
		return true
	}
	return false
}

// activityView is the history as a page reads it. every series has
// activityWindow values, oldest first, the last for the interval that ended
// at End. null is a gap, where central did not see the machine throughout.
type activityView struct {
	// Run is this run of central, whose history it is, and UptimeMillis how
	// long it has served environments.
	Run             string
	UptimeMillis    int64
	IntervalSeconds int64
	End             time.Time
	Environments    []*environmentActivityView
}

// environmentActivityView is one machine's. Generation is the one its newest
// sample was seen in, absent where that is a gap. UptimeMillis is how long its
// mega has been up. RangerStartMillis, on the read of one machine alone, is
// how long that mega had been when it launched the Ranger that runs now
// (server.StateView). both are absent where the machine does not say, and
// like the link's own are there only while that sample is of the live machine.
type environmentActivityView struct {
	ID                string
	Generation        *int64
	UptimeMillis      *int64 `dd:",+omitempty"`
	RangerStartMillis *int64 `dd:",+omitempty"`
	Link              *linkActivityView
	Projects          []*projectActivityView
}

// linkActivityView is in bytes a second, received into central and sent out
// of it. UptimeMillis is how long this connection has been up.
type linkActivityView struct {
	UptimeMillis    *int64 `dd:",+omitempty"`
	Received        []*int64
	Sent            []*int64
	RoundTripMicros []*int64
}

// projectActivityView counts a project's conversations in each interval, each
// in at most one of the three. Conversations is on the read of one machine
// alone.
type projectActivityView struct {
	ID            string
	Quiet         []*int64
	Output        []*int64
	Waiting       []*int64
	Conversations []*conversationActivityView `dd:",+omitempty"`
}

// conversationActivityView is the intervals a conversation is counted in, as
// places in the series.
type conversationActivityView struct {
	ID      string
	Quiet   []int
	Output  []int
	Waiting []int
}

// activity reads the history: every machine's, or with ?environment= that
// one's, its conversations with it (GET /api/activity).
func (s *Server) activity(w http.ResponseWriter, r *http.Request, _ Session) {
	query := r.URL.Query()
	view, err := s.environments.activity(query.Get("environment"), query.Has("environment"))
	if err != nil {
		refuseAsked(w, r, err)
		return
	}
	view.Run = s.run
	// on one line, unlike central's other answers: indented, each of its many
	// numbers would have a line of its own.
	data, err := dd.UnbindJSONL(view)
	if err != nil {
		dl.Errorf("encoding the activity: %v", err)
		refuse(w, r, http.StatusInternalServerError, codeInternal, "central could not give the activity")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if _, err := w.Write(data); err != nil {
		dl.Debugf("writing the activity: %v", err)
	}
}

// activity is the history of every enrolled machine, in the order they
// joined, or of the one with this id, by conversation too. the lock is held
// only to take the samples, which do not change.
func (e *environments) activity(id string, one bool) (*activityView, error) {
	e.mu.Lock()
	enrolled := slices.Clone(e.store.Document().Environments)
	if one {
		held, ok := e.enrolled(id)
		if !ok {
			e.mu.Unlock()
			return nil, errNoEnvironment
		}
		enrolled = []Environment{held}
	}
	now, slot, began := e.now(), e.slot, e.began
	samples, up := make([][]*sample, len(enrolled)), make([]uptimes, len(enrolled))
	for i, held := range enrolled {
		if m := e.machines[held.ID]; m != nil {
			samples[i], up[i] = m.samples, m.uptimes(now, slot)
		}
	}
	e.mu.Unlock()

	view := &activityView{UptimeMillis: now.Sub(began).Milliseconds(), IntervalSeconds: int64(activityInterval / time.Second), End: began.Add(time.Duration(slot) * activityInterval).UTC(), Environments: []*environmentActivityView{}}
	for i, held := range enrolled {
		shown := newEnvironmentActivityView(held.ID, samples[i], slot, one)
		shown.UptimeMillis, shown.Link.UptimeMillis = up[i].mega, up[i].link
		if one {
			shown.RangerStartMillis = up[i].rangerStart
		}
		view.Environments = append(view.Environments, shown)
	}
	return view, nil
}

// uptimes is how long a machine's link and its mega have been up, and had been
// when it launched its Ranger, in milliseconds, each nil where not known.
type uptimes struct {
	link, mega, rangerStart *int64
}

// uptimes are a machine's now, or none where its newest sample is not of the
// live machine. its mega's is what it last reported and the time since, so it
// goes on between reports. environments.mu is held.
func (m *machine) uptimes(now time.Time, slot int64) uptimes {
	if !m.live || len(m.samples) == 0 {
		return uptimes{}
	}
	if newest := m.samples[len(m.samples)-1]; newest.slot != slot || newest.generation != m.generation {
		return uptimes{}
	}
	link := now.Sub(m.attached).Milliseconds()
	up := uptimes{link: &link, rangerStart: m.report.RangerStartMillis}
	if m.report.UptimeMillis != nil {
		mega := *m.report.UptimeMillis + now.Sub(m.reportedAt).Milliseconds()
		up.mega = &mega
	}
	return up
}

// newEnvironmentActivityView lays a machine's samples out over the window
// that ends at slot.
func newEnvironmentActivityView(id string, samples []*sample, slot int64, byConversation bool) *environmentActivityView {
	place := func(s *sample) int { return int(s.slot-slot) + activityWindow - 1 }
	// zeros is a series of nothing counted, with the machine's gaps in it.
	zeros := func() []*int64 {
		series := make([]*int64, activityWindow)
		for _, s := range samples {
			series[place(s)] = new(int64)
		}
		return series
	}
	link := &linkActivityView{Received: zeros(), Sent: zeros(), RoundTripMicros: zeros()}
	view := &environmentActivityView{ID: id, Link: link, Projects: []*projectActivityView{}}
	projects := map[string]*projectActivityView{}
	conversations := map[string]*conversationActivityView{}
	for _, s := range samples {
		at := place(s)
		*link.Received[at], *link.Sent[at], *link.RoundTripMicros[at] = s.received, s.sent, s.roundTrip.Microseconds()
		if s.slot == slot {
			view.Generation = &s.generation
		}
		for _, c := range s.contributions {
			p := projects[c.project]
			if p == nil {
				p = &projectActivityView{ID: c.project, Quiet: zeros(), Output: zeros(), Waiting: zeros()}
				projects[c.project] = p
				view.Projects = append(view.Projects, p)
			}
			*pick(c.kind, p.Quiet, p.Output, p.Waiting)[at]++
			if !byConversation {
				continue
			}
			v := conversations[c.conversation]
			if v == nil {
				v = &conversationActivityView{ID: c.conversation}
				conversations[c.conversation] = v
				p.Conversations = append(p.Conversations, v)
			}
			places := pick(c.kind, &v.Quiet, &v.Output, &v.Waiting)
			*places = append(*places, at)
		}
	}
	return view
}

// pick is the one of three that goes with a kind.
func pick[T any](kind contributionKind, quiet, output, waits T) T {
	switch kind {
	case quietWork:
		return quiet
	case workWithOutput:
		return output
	default:
		return waits
	}
}

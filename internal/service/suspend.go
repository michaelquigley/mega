package service

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
)

// suspendExit is how long SuspendProject waits for the runtimes it released
// to exit, all of them together; a variable so a test can shorten it.
var suspendExit = ReleaseTimeout

// projectUse is what is under way in a project that its conversations do not
// show: the operations admitted to it (admitLocked), each counted until it
// ends, whatever it does without s.mu, and whether it is being suspended. it
// is held in memory only.
type projectUse struct {
	admitted   int
	suspending bool
}

var (
	errSuspended  = newError(CodeConflict, "the project is suspended; resume the project first")
	errSuspending = newError(CodeConflict, "the project is being suspended; wait for that to finish")
)

// admitLocked admits an operation that runs something in a project's
// checkout, or asks its Ranger to, and refuses it while the project is
// suspended or being suspended. the project is not suspended or removed until
// done is called, so the caller calls it once the last of the operation is
// over, without s.mu. callers hold s.mu.
func (s *Service) admitLocked(project model.Project) (done func(), err error) {
	use := s.uses[project.ID]
	switch {
	case project.Suspended:
		return nil, errSuspended
	case use.suspending:
		return nil, errSuspending
	}
	use.admitted++
	s.uses[project.ID] = use
	return func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		use := s.uses[project.ID]
		use.admitted--
		s.setUseLocked(project.ID, use)
	}, nil
}

// admitConversationLocked is admitLocked for a conversation's project.
// callers hold s.mu.
func (s *Service) admitConversationLocked(conv model.Conversation) (done func(), err error) {
	project, err := s.projectLocked(conv.ProjectID)
	if err != nil {
		return nil, err
	}
	return s.admitLocked(project)
}

// setUseLocked keeps what is under way in a project, and nothing once nothing
// is. callers hold s.mu.
func (s *Service) setUseLocked(projectID string, use projectUse) {
	if use == (projectUse{}) {
		delete(s.uses, projectID)
		return
	}
	s.uses[projectID] = use
}

// UseProject admits an operation outside the service that works in a
// project's checkout, as a request passed to its Ranger does: not_found for a
// project that is not registered, and a conflict for one that is suspended or
// being suspended. done ends it. callers do not hold s.mu.
func (s *Service) UseProject(projectID string) (done func(), err error) {
	_, done, err = s.useProject(projectID)
	return done, err
}

// useProject is UseProject with the project as it was admitted.
func (s *Service) useProject(projectID string) (model.Project, func(), error) {
	if err := s.lockOpen(); err != nil {
		return model.Project{}, nil, err
	}
	defer s.mu.Unlock()
	project, err := s.projectLocked(projectID)
	if err != nil {
		return model.Project{}, nil, err
	}
	done, err := s.admitLocked(project)
	return project, done, err
}

// SuspendProject puts a project away: its idle runtimes are released, and
// once every one is seen to exit cleanly the project is recorded suspended
// and takes no work until ResumeProject. it is refused, with nothing stopped,
// while any of its conversations is at work or uncertain (holdOf), or while
// anything else admitted to it is under way. a runtime that does not exit in
// time, or not cleanly, leaves the project active and the runtimes already
// stopped stopped: nothing is started again, and nothing suspends it later.
// suspending a suspended project changes nothing.
//
// what it knows of processes is what the adapters' own checks at an exit
// find. a process an agent moved out of its runtime's process group is not
// seen, so a suspended project says nothing of whether its files are at rest.
func (s *Service) SuspendProject(id string) error {
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		return newError(CodeUnavailable, "the service is shutting down")
	}
	project, err := s.projectLocked(id)
	if err != nil || project.Suspended {
		s.mu.Unlock()
		return err
	}
	if err := s.suspendRefusalLocked(id); err != nil {
		s.mu.Unlock()
		return err
	}
	// from here nothing is admitted to the project until this returns.
	s.setUseLocked(id, projectUse{suspending: true})
	defer func() {
		s.setUseLocked(id, projectUse{})
		s.mu.Unlock()
	}()

	type release struct {
		title string
		inc   *incarnation
	}
	var releases []release
	// one deadline for them all, counted from before the first is asked.
	deadline, cancel := context.WithTimeout(context.Background(), suspendExit)
	defer cancel()
	for _, conv := range s.reg.Snapshot().Conversations {
		if l := s.live[conv.ID]; conv.ProjectID == id && l != nil && l.runtime != nil {
			releases = append(releases, release{title: conv.Title(), inc: l.inc})
			// each stop fences its runtime before it closes its input
			// (releaseRuntime), on a goroutine of its own. it is not fenced
			// here as well: an adapter that stalled there would hold this past
			// the deadline.
			s.beginStopLocked(l, &model.Event{Status: model.StatusStopping})
		}
	}
	if len(releases) > 0 {
		s.mu.Unlock()
		for _, r := range releases {
			select {
			case <-r.inc.exited:
			case <-deadline.Done():
			}
		}
		s.mu.Lock()
	}

	if s.closed {
		return newError(CodeUnavailable, "the service is shutting down, so the project is not suspended")
	}
	// an exit closes its channel, and says what was wrong with it, under s.mu.
	var wrong []string
	for _, r := range releases {
		select {
		case <-r.inc.exited:
			if r.inc.fault != "" {
				wrong = append(wrong, fmt.Sprintf("'%s' did not stop cleanly (%s)", r.title, r.inc.fault))
			}
		default:
			wrong = append(wrong, fmt.Sprintf("'%s' was released and has not exited yet", r.title))
		}
	}
	if len(wrong) > 0 {
		return newError(CodeConflict, fmt.Sprintf("the project stays active: %s; any other agent already released stays stopped, so check for processes still running before suspending it again", strings.Join(wrong, ". ")))
	}
	if project, err = s.projectLocked(id); err != nil {
		return err
	}
	for _, conv := range s.reg.Snapshot().Conversations {
		if l := s.live[conv.ID]; conv.ProjectID == id && (holdOf(conv, l) != holdNone || (l != nil && l.runtime != nil)) {
			return newError(CodeConflict, fmt.Sprintf("the project stays active: '%s' is not at rest", conv.Title()))
		}
	}
	if _, err := s.changeProjectLocked(id, func(p *model.Project) { p.Suspended = true }); err != nil {
		return err
	}
	// a quick return reads the checkout afresh.
	delete(s.envs, id)
	s.paths.drop(project.Checkout)
	return nil
}

// suspendRefusalLocked says why a project cannot be suspended now, naming
// every conversation in the way, or returns nil. callers hold s.mu.
func (s *Service) suspendRefusalLocked(projectID string) error {
	use := s.uses[projectID]
	if use.suspending {
		return errSuspending
	}
	var held []string
	for _, conv := range s.reg.Snapshot().Conversations {
		if conv.ProjectID != projectID {
			continue
		}
		l := s.live[conv.ID]
		says := ""
		switch holdOf(conv, l) {
		case holdNone:
			continue
		case holdRequest:
			says = "has a pending request; answer it"
		case holdUnsupervised:
			says = "lost supervision when the service restarted and its execution is uncertain; resume the conversation"
		case holdStopping:
			says = "has a runtime stopping; wait for it to stop"
		case holdStarting:
			says = "has a runtime starting; wait for it to settle"
		case holdTurn:
			says = "has a turn in flight; wait for it to finish"
		case holdBackground:
			says = fmt.Sprintf("has background work running (%s); wait for it to finish", jobNames(l.background))
		case holdSwitching:
			says = "has a model or permission mode change under way; wait for it"
		}
		held = append(held, fmt.Sprintf("'%s' %s", conv.Title(), says))
	}
	if len(held) > 0 {
		return newError(CodeConflict, fmt.Sprintf("the project was not suspended, and nothing was stopped: %s", strings.Join(held, ". ")))
	}
	if use.admitted > 0 {
		return newError(CodeConflict, "the project was not suspended, and nothing was stopped; something is still at work in its checkout, such as a launch being prepared or a list being read; try again in a moment")
	}
	return nil
}

// jobNames names background jobs for a refusal, each by the first line of
// what it is.
func jobNames(jobs []model.BackgroundJob) string {
	names := make([]string, len(jobs))
	for i, job := range jobs {
		name := defaultName(job.Description)
		if name == "" {
			name = job.ID
		}
		names[i] = "'" + name + "'"
	}
	return strings.Join(names, ", ")
}

// releaseFault is what was wrong with a runtime's exit for one waiting to
// call its project suspended, or empty: work it still had, read before the
// exit clears it, and an exit recorded as an error or whose processes could
// not be checked. an ordinary failure status on an idle runtime that was
// asked to stop is neither. callers hold s.mu.
func releaseFault(left string, recorded *model.Event, err error) string {
	var wrong []string
	if left != "" {
		wrong = append(wrong, left)
	}
	if recorded.Status == model.StatusError {
		wrong = append(wrong, summarize(recorded.Text))
	}
	// alone or joined with a failure status, which the event is worded for.
	if errors.Is(err, harness.ErrUnchecked) {
		wrong = append(wrong, harness.ErrUnchecked.Error())
	}
	return strings.Join(wrong, "; ")
}

// outstanding is the work a runtime has not finished, in words, or empty.
// callers hold s.mu.
func (l *live) outstanding() string {
	var left []string
	if l.turnActive || len(l.unstarted) > 0 {
		left = append(left, "a turn was in flight")
	}
	if len(l.pending) > 0 {
		left = append(left, "a request was pending")
	}
	if len(l.background) > 0 {
		left = append(left, "background work was running: "+jobNames(l.background))
	}
	return strings.Join(left, ", ")
}

// ResumeProject takes a suspended project up again, where its checkout can be
// worked in at this moment. it runs nothing and starts nothing: the next
// Start or prompt meets the ordinary checks. resuming an active project
// changes nothing.
func (s *Service) ResumeProject(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return newError(CodeUnavailable, "the service is shutting down")
	}
	project, err := s.projectLocked(id)
	if err != nil {
		return err
	}
	if s.uses[id].suspending {
		return errSuspending
	}
	if !project.Suspended {
		return nil
	}
	if err := s.checkoutLocked(project); err != nil {
		return err
	}
	_, err = s.changeProjectLocked(id, func(p *model.Project) { p.Suspended = false })
	return err
}

package service

import (
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// errArchived refuses anything but a read, a rename, a removal or a
// re-activation of an archived conversation.
var errArchived = newError(CodeConflict, "the conversation is archived; re-activate it first")

// refuseArchived refuses work in an archived conversation: an archived
// conversation is read, renamed, removed or re-activated, and nothing else.
func refuseArchived(conv model.Conversation) error {
	if !conv.ArchivedAt.IsZero() {
		return errArchived
	}
	return nil
}

// archiveExit is how long Archive waits for a runtime it released to exit;
// a variable so a test can shorten it.
var archiveExit = ReleaseTimeout

// Archive takes a conversation off the active list, kept whole: its log and
// its native session stay, and nothing is written to the log by the archive
// itself. a conversation with an idle runtime, one with no turn in flight, no
// pending request and no background job, has it released first, as Release
// does, and is archived once the runtime is seen to exit. it is refused while
// work or a request is outstanding, a runtime is starting or stopping, or
// supervision was lost; unread output does not stop it. archiving an archived
// conversation changes nothing.
func (s *Service) Archive(id string) error {
	s.mu.Lock()
	conv, err := s.conversationLocked(id)
	if err != nil || !conv.ArchivedAt.IsZero() {
		s.mu.Unlock()
		return err
	}
	l := s.live[id]
	if err := archiveRefusal(conv, l); err != nil {
		s.mu.Unlock()
		return err
	}
	if l == nil || l.runtime == nil {
		defer s.mu.Unlock()
		return s.updateConversation(id, func(c *model.Conversation) { c.ArchivedAt = time.Now() })
	}
	// idle as of now, under the lock that a prompt, an answer or a start also
	// takes: the release begins before any of them can, and once it has,
	// each is refused as the runtime stopping.
	rt, inc := l.runtime, l.inc
	s.beginStopLocked(l, &model.Event{Status: model.StatusStopping})
	s.mu.Unlock()
	// fenced as Release fences, outside s.mu.
	rt.Stopping()

	select {
	case <-inc.exited:
	case <-time.After(archiveExit):
		return newError(CodeConflict, "the runtime was released but has not exited yet, so the conversation is not archived; archive it once it has stopped")
	}

	if s.archiveExited != nil {
		s.archiveExited()
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if conv, err = s.conversationLocked(id); err != nil || !conv.ArchivedAt.IsZero() {
		return err
	}
	// whatever came between the exit and this lock: a prompt that started a
	// new runtime is left to run, and the conversation stays active.
	l = s.live[id]
	if err := archiveRefusal(conv, l); err != nil {
		return err
	}
	if l != nil && l.runtime != nil {
		return newError(CodeConflict, "the conversation started a new runtime as its last one was released, so it is not archived")
	}
	if l != nil && l.fault {
		// recorded as an error, such as processes it left running: the
		// conversation stays in view, where its history says so.
		return newError(CodeConflict, "the runtime did not stop cleanly as it was released, so the conversation is not archived; its history says why")
	}
	return s.updateConversation(id, func(c *model.Conversation) { c.ArchivedAt = time.Now() })
}

// hold is what keeps an idle conversation's runtime from being released now.
type hold int

const (
	holdNone         hold = iota // no runtime, or an idle one
	holdRequest                  // a request is pending
	holdUnsupervised             // supervision was lost
	holdStopping                 // its runtime is stopping
	holdStarting                 // its runtime is starting
	holdTurn                     // a turn is in flight, or a prompt on its way to one
	holdBackground               // a background job is running
	holdSwitching                // a model or permission mode change is under way
)

// holdOf says what keeps a conversation from being put away now, with its
// runtime released if it has one: what Archive and SuspendProject both ask.
// callers hold s.mu.
func holdOf(conv model.Conversation, l *live) hold {
	switch {
	case l != nil && len(l.pending) > 0:
		return holdRequest
	case conv.Runtime == model.RuntimeUnsupervised:
		return holdUnsupervised
	case l != nil && l.releasing:
		return holdStopping
	case l != nil && l.busy:
		return holdStarting
	case l == nil || l.runtime == nil:
		// a runtime recorded running with none in hand is a launch on its way.
		if conv.Runtime == model.RuntimeRunning {
			return holdStarting
		}
		return holdNone
	case l.facts == nil:
		// in hand, and yet to report the session it holds.
		return holdStarting
	case l.turnActive || len(l.unstarted) > 0:
		return holdTurn
	case len(l.background) > 0:
		return holdBackground
	case l.switching:
		return holdSwitching
	}
	return holdNone
}

// archiveRefusal says why a conversation cannot be archived now, or returns
// nil when it can: with no runtime, or with an idle running one that the
// archive releases. callers hold s.mu.
func archiveRefusal(conv model.Conversation, l *live) error {
	says := ""
	switch holdOf(conv, l) {
	case holdNone:
		return nil
	case holdRequest:
		says = "the conversation has a pending request; answer it before archiving it"
	case holdUnsupervised:
		says = "the conversation lost supervision when the service restarted and its execution is uncertain; resume it before archiving it"
	case holdStopping:
		says = "the conversation's runtime is stopping; wait for it to stop before archiving it"
	case holdStarting:
		says = "the conversation's runtime is starting; wait for it to settle before archiving it"
	case holdTurn:
		says = "the conversation has a turn in flight; wait for it to finish before archiving it"
	case holdBackground:
		says = "the conversation has background work running; wait for it to finish before archiving it"
	case holdSwitching:
		says = "a model or permission mode change is under way; wait for it before archiving it"
	}
	return newError(CodeConflict, says)
}

// Reactivate makes an archived conversation active again, in the place it
// always had in its project's order. re-activating an active conversation
// changes nothing.
func (s *Service) Reactivate(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	conv, err := s.conversationLocked(id)
	if err != nil {
		return err
	}
	if conv.ArchivedAt.IsZero() {
		return nil
	}
	return s.updateConversation(id, func(c *model.Conversation) { c.ArchivedAt = time.Time{} })
}

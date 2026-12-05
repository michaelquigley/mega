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

// Archive takes a conversation at rest off the active list, kept whole: its
// log and its native session stay, and nothing is written to the log. it is
// refused while the conversation's runtime is in any state but none, or a
// request is pending; unread output does not stop it. archiving an archived
// conversation changes nothing.
func (s *Service) Archive(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	conv, err := s.conversationLocked(id)
	if err != nil {
		return err
	}
	if !conv.ArchivedAt.IsZero() {
		return nil
	}
	l := s.live[id]
	switch {
	case l != nil && len(l.pending) > 0:
		return newError(CodeConflict, "the conversation has a pending request; answer it before archiving it")
	case conv.Runtime == model.RuntimeUnsupervised:
		return newError(CodeConflict, "the conversation lost supervision when the service restarted and its execution is uncertain; resume it before archiving it")
	case l != nil && l.busy:
		return newError(CodeConflict, "the conversation is starting a runtime; wait for it to settle before archiving it")
	case conv.Runtime == model.RuntimeRunning || (l != nil && (l.runtime != nil || l.releasing)):
		return newError(CodeConflict, "the conversation has a runtime; release it before archiving it")
	}
	return s.updateConversation(id, func(c *model.Conversation) { c.ArchivedAt = time.Now() })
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

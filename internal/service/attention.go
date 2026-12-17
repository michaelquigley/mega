package service

import "github.com/michaelquigley/mega/internal/model"

// Read moves the conversation's reading position to seq, never back and never
// past its last event. it acknowledges what was read and nothing more: a
// pending request stays pending until it is answered.
func (s *Service) Read(conversationID string, seq int64) error {
	if seq < 0 {
		return newError(CodeInvalid, "the reading position cannot be negative")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	conv, err := s.conversationLocked(conversationID)
	if err != nil {
		return err
	}
	l, err := s.liveLocked(conversationID)
	if err != nil {
		return err
	}
	seq = min(seq, l.log.LastSeq())
	if seq <= conv.ReadSeq {
		return nil
	}
	return s.updateConversation(conversationID, func(c *model.Conversation) {
		if seq > c.ReadSeq {
			c.ReadSeq = seq
		}
	})
}

// needsYou is the conversations waiting on the operator, in the order to take
// them (model.NeedsYou).
func needsYou(conversations []ConversationView) []string {
	all := make([]model.Attending, 0, len(conversations))
	for _, conv := range conversations {
		all = append(all, model.Attending{ID: conv.ID, Attention: conv.Attention, At: conv.AttentionAt})
	}
	return model.NeedsYou(all)
}

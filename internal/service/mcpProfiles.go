package service

import (
	"fmt"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
)

// MCPProfile is a named group of MCP servers the operator's config defines,
// in its order. a conversation holds only the name, and each launch looks it
// up here.
type MCPProfile struct {
	Name    string
	Servers []harness.StdioServer
}

// MCPOffer is a profile as a page may see it: its name and its servers'
// names, and nothing of what they run.
type MCPOffer struct {
	Name    string
	Servers []string
}

// mcpServers is what a launch with the named profile adds: nothing for no
// name. ok is false for a name the config does not hold.
func (s *Service) mcpServers(name string) (servers []harness.StdioServer, ok bool) {
	if name == "" {
		return nil, true
	}
	for _, p := range s.mcpProfiles {
		if p.Name == name {
			return p.Servers, true
		}
	}
	return nil, false
}

// checkMCPProfile refuses a name that cannot be chosen. empty is a choice.
func (s *Service) checkMCPProfile(name string) error {
	if _, ok := s.mcpServers(name); !ok {
		return newError(CodeInvalid, fmt.Sprintf("there is no MCP profile '%s' on this machine", name))
	}
	return nil
}

// mcpOffers is the catalog as State carries it.
func (s *Service) mcpOffers() []MCPOffer {
	offers := make([]MCPOffer, 0, len(s.mcpProfiles))
	for _, p := range s.mcpProfiles {
		offer := MCPOffer{Name: p.Name}
		for _, server := range p.Servers {
			offer.Servers = append(offer.Servers, server.Name)
		}
		offers = append(offers, offer)
	}
	return offers
}

// SetConversationMCPProfile records the MCP profile a stopped conversation's
// next launch asks for, empty for none. it starts nothing, and is refused
// while the conversation has a runtime, whose servers it could not change.
func (s *Service) SetConversationMCPProfile(conversationID, name string) (ConversationView, error) {
	if err := s.checkMCPProfile(name); err != nil {
		return ConversationView{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	conv, l, err := s.idleCheckLocked(conversationID)
	if err != nil {
		return ConversationView{}, err
	}
	if conv.Runtime == model.RuntimeRunning || l.runtime != nil || l.switching {
		return ConversationView{}, newError(CodeConflict, "the conversation has a runtime; release it to change its MCP profile")
	}
	if err := s.updateConversation(conversationID, func(c *model.Conversation) { c.MCPProfile = name }); err != nil {
		return ConversationView{}, err
	}
	conv.MCPProfile = name
	return s.viewLocked(conv), nil
}

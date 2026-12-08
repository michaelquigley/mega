---
title: harness session names
state: researching
created: 2026-11-19
tags: [enhancement]
---

all 3 harnesses support setting a "name" sessions, which can be used to find and open sessions through the harness interface. we might consider pushing our naming into those sessions?

## what would be pushed, 2026-12-08

Since `a-name-is-optional`, a conversation's stored name may be empty, and what it is called is worked out: its name, else its first working context, else its types (`model.Conversation.Title`). A session's name in the harness would be that, and it changes when the first working context does.

---
title: lowercase nothing waiting
state: researching
created: 2026-12-07
tags: [enhancement]
---

in the "NEEDS YOU" section... "Nothing waiting." should be "nothing waiting."

## background

Noted by the planning agent on 2026-12-08.

- **It is one string,** in `ui/src/components/Sidebar.tsx`, shown under the needs-you heading when nothing waits.
- **Two lines beside it are written the same way:** "No projects yet." and, since the filter, "No conversation matches the filter." Whether they follow is a question for the batch.

## the page batch, 2026-12-08

Planned with `featured-conversational-context` and `releasestart-location-consistency`, as one handoff. How the batch is run is on `featured-conversational-context`.

### what changes

- **The needs-you list's empty line reads "nothing waiting."**
- **Whether the two lines written the same way follow** is asked of Michael with the prompt: "No projects yet." and "No conversation matches the filter." The planning agent's lean is that all three do, since they are the side panel's three empty lines and would otherwise read two ways. Until he answers, only the line this card names changes.

### how it is shown

The side suite's two steps that look for the line by its words are changed with it, and the firstrun suite's step for "No projects yet." only if that line changes.

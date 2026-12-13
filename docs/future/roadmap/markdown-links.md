---
title: markdown links
state: evaluating
created: 2026-12-01
tags: [enhancement]
---

markdown links don't seem to be working in the conversation view. i'll often see codex models embedding things like:

```
I recorded the handoff on the usage card. After your commit, step 2 is ready for the implementer: show Claude and Codex subscription limits in a side-panel pop-out using reports from running conversations. [Usage card](/home/michael/Repos/q/products/mega/docs/future/roadmap/usage.md:126)
```

this just renders as `Usage card` in the text with no link.

## Decision, 2026-12-12

Michael needs to see and copy the destination without copying a whole response into a text editor. That includes a path with a line number, an HTML mock-up and an image. His call was to make URLs and paths universally easy to copy. This is the second pass of the batch with [path search in New conversation](path-searching-in-new-conversation.md).

Keep the label, make the destination visible and give it its own copy control. Include the destination in Copy as plain text. Keep the current rules for opening web and mail links. A path is text to copy, including any line number. Leave opening files to the operator. No file reads, image loads or editor integration.

## Built, 2026-12-12

Paths appear in the message beside their labels. Each destination has a copy button whose title gives the address. A linked image has two, one for the image and one for the enclosing link. The [conversation suite](../../../checks/conversation.mjs) checks what reaches the clipboard from a prompt and a reply, including the example above, and that no image is fetched.

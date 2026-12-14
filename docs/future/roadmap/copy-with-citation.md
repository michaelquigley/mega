---
title: copy with citation
state: researching
created: 2026-12-12
tags: [feature]
---

Let Michael copy an agent's reply with its source already written above it. When he pastes it into the planning conversation, the planner can tell whose words they are and which piece of work they came from. The same copy is on his own prompts, and on a fenced block inside a prompt or a reply.

## Why

Michael usually types `implementer return:` before pasting a report. With two implementers on one project, it helps to know which one returned it. The same thing goes the other way when he carries the planner's response back.

## Decisions, 2026-12-14

Michael's rulings, from the design conversation of that day.

- **The credit is one line above the quote.** It says `reply from`, then the project and the title as the control bar's hover title already gives them, then the types in parentheses. He wants to try this wording in use. `implementer return:` is not built: it needs a map from types to role nouns, and "return" presumes what kind of message it is.
- **Prompts have it too.** A prompt is credited as `prompt to`, so Michael's words are never credited to the agent.
- **A fenced block has it too.** A prompt for another agent, or a response to carry back, is often a fenced block inside a larger message. His words: "it is important that the reply/prompt copy is available from embedded code blocks."
- **A selection is left out of this cut,** and so are controls that follow a long message. Both are under [Deferred and why](#deferred-and-why).
- **A block's credit is its message's, unchanged.** Nothing says the quote is part of a longer message. A quote does not claim to be everything that was said.
- **Nothing is cited while a reply streams.** The streaming reply has no whole-message controls today. Its blocks keep their plain Copy and gain the citation when the reply lands.
- **A block keeps its fence.** Michael asked whether dropping it was forced by Markdown. It is not: a fence nests inside a quote with no extension, and the page's parser reads it as a quote holding a code block (checked 2026-12-14). The first proposal dropped the fence, so a carried prompt arrived as prose and real code as bare quoted lines, which the recipient's page renders as a paragraph. He ruled to keep it.

## The paste

Pressing “Copy with citation” on a finished reply, then pasting into the planner's draft:

```text
reply from mega / conversation-switcher-on-the-rail · stage-2 (implementation):

> Closing the list posts the held read. Choosing another conversation
> leaves the reply unread.
```

The same control on one of Michael's prompts there leads with `prompt to mega / conversation-switcher-on-the-rail · stage-2 (implementation):`.

- **The credit.** `reply from` or `prompt to`, the project's name, a slash, the conversation's title, the types, and a colon.
  - The types are the operator's names, in words, as `spoken` in `ui/src/naming.ts` writes a list: `(implementation)`, `(design and planning)`. A type of his own is written as he named it.
  - There are no parentheses for a conversation with no types, or for one whose title is already its types, which is one with no working context and no name: `reply from mega / design · planning:`.
- **The quote.** A blank line, then the text with every line led by `> `, and an empty line as `>`. Blank lines at the text's ends are dropped. Every line carries the mark, so nothing in the text can end the quote early or pass for a second credit outside it.
- **After it.** The copy ends with a blank line, so what Michael types after pasting is outside the quote.
- **A message's control** quotes what Copy as markdown copies: the text as recorded. Fences, tables and links survive.
- **A block's control** quotes the block in its fence, under the credit of the message it is in. The control writes the fence itself: the block's text with its language, in a fence longer than any run of backticks inside.

A planning reply that holds the implementer's prompt in a fence:

````text
Here is the prompt for the implementer.

```text
Build copy with citation as its card has it.
```
````

The block's own “Copy with citation” gives:

````text
reply from mega / copy-with-citation (design and planning):

> ```text
> Build copy with citation as its card has it.
> ```
````

Real code keeps its fence and language, and the recipient sees where the carried prompt starts and stops. In the recipient's page the prompt shows as a code block, as it does at the source: long lines scroll sideways and more than 40 lines collapse. The block's plain Copy still gives the bare text.

The citation is plain text, so it works in another mega, a terminal or a note. The existing copies as Markdown and plain text stay as they are, and so does a block's own Copy. As with a [narratus passage](change-digestion.md#narratus-2026-12-12), the source should make sense wherever it lands.

## Seam calls

| Boundary | Call | Why / revisit when |
| --- | --- | --- |
| Title / credit | The service works out the title. The page composes the credit from the project's name, the title and the types, in one function that the control bar's hover title also uses. | One place renders it today. Revisit when hand-off writes where a draft came from: the wording then needs one home. |
| Copy / hand-off | The copy is clipboard text and nothing else: no service call, no row in the source conversation, and no id, address or time in the text. | The recipient gets no handle on the source conversation. Revisit with hand-off or jumping back. |
| Clipboard | Every copy goes through `CopyButton`, which shows a failed write on the control. | No second path to the clipboard. |

## Build and check

One UI batch. Nothing in the service, registry, logs or adapters changes, so no `make e2e`.

- **The text** is three pure functions in a new `ui/src/citation.ts`: the credit, a text quoted under a credit, and a block's text in its fence. The `project / title` identity moves to `ui/src/naming.ts`, shared with `InputPanel`'s `bar-identity` title. Beside it goes a test for types the title does not say, as `unsaid` is for contexts. The page still never works out a title.
- **A message.** `BlockCopy` in `Copy.tsx` gains a third control, “Copy with citation”, with the `format_quote` icon, added to `Icon.tsx`. `EventList` takes the project's name, the title and the types from `ConversationView`.
- **A block.** `CodeBlock` in `Markdown.tsx` gains the same control beside its Copy. `Markdown` is memoized on its text and its components are one module-level table, so the credit reaches `CodeBlock` through a React context that `EventList` provides around each landed message. With no provider there is no control, which is how the streaming reply has none.
- **Layout.** A message's first line wraps around `.block-copy` when the message holds a link's copy button, and the conversation suite measures that. Both follow the wider group.
- **A stale page** cites as the other copies copy, naming the conversation as the page last knew it.

Check in `checks/conversation.mjs`, reading the clipboard after real presses, as the link steps do:

- a reply and a prompt in a conversation with a working context, a name and one type, each copy compared whole: the credit, the quote and the closing blank line;
- the credit with two types, a type of the operator's own, no types, and a title that is already the types;
- a reply holding a fenced block, a blank line and a line that reads like a credit: every line of the quote starts with `>`, and the fence is intact;
- a block's control in a reply and in a prompt, each with its message's credit and the block in its fence: one with a language, one with none, and one whose text holds a run of three backticks, which gets a longer fence;
- no citation control on the streaming reply or its blocks, on a question, or on an action's command, input or output, and the existing copies unchanged;
- the paste itself: paste a reply's citation into another conversation's reply box, type a line after it and send. The prompt shows the credit, the quote, and the typed line outside the quote. Then a block's: the prompt shows a quote holding a code block.

Save a reply with a block, hovered, in both palettes, for Michael's look at three controls on a message and two on a block.

Update the design, the guide, the glossary, the README, the checks guide and Unreleased in the build. Run `make test`, `make checks` and the batch Terminus review.

## Deferred and why

- **A selection.** Considered: a selection copies the whole blocks it touches, cut from the recorded text by the renderer's source positions, so a fence survives exactly. Michael left it out as likely complex for a first cut. The block's control covers a prompt or a response inside a larger message. Revisit if he finds himself wanting one finding out of a long return.
- **Controls that follow a long message.** The copy controls sit at a message's top right and scroll away with it, as the stylesheet reads, so copying a long return starts with a scroll to its first line. Left off the initial build.
- **A time or a locator** in the citation, and [jumping back to the source](t3-code.md#a-way-back-to-what-was-said).
- **Known limit.** A block inside a pasted citation is credited to the prompt it now sits in, not to where the words first came from. Cite it from the source conversation.

## Separate work

[Hand-off between conversations](hand-off-between-conversations.md) would let Michael pick a recipient and put the text in that conversation's draft. Here he chooses the destination by pasting. Copying sends nothing and gives the recipient no access to the original conversation.

## Built, 2026-12-14

Built as one UI batch, uncommitted. Nothing in the service, registry, logs or adapters changed. Michael passed both looks: three controls on a message and two on a block, then the row above an opening block.

- **The text.** `credit`, `quoted` and `fenced` are in `ui/src/citation.ts`, beside the `Citing` context. `identity` and `unsaidTypes` are in `ui/src/naming.ts`, and the control bar's `bar-identity` title now uses `identity`.
- **A message.** `BlockCopy` gains Copy with citation as its third control, with the `format_quote` icon. `EventList` takes the project's name, the title and the unsaid types from `ConversationView`, and wraps each landed message's `Markdown` in `Citing`.
- **A block.** `CodeBlock` reads `Citing` and puts its control beside Copy in a `.code-copy` group. With no provider, as on the streaming reply, there is none. An indented block is cited the same way, in a fence with no language.
- **Layout.** A message whose first thing is a code block puts its controls in a row above the block, so they no longer cover the block's own. Before the fix, Playwright reported the message's controls intercepting both of the block's. It came from Terminus `53a170ef0cbe`, and Michael took it. The link wrap needed no change.
- **Checks.** `checks/conversation.mjs` has 214 steps, covering every case above, a fence-only reply's controls with real clicks, and the paste with Ctrl+V. `make test` and the complete `make checks` passed. Terminus `53a170ef0cbe` and `a9b0bc0313fc` were both clean. Their advisories, and the one Michael declined, are in the [journal](../../journal/2026-12-14.md).

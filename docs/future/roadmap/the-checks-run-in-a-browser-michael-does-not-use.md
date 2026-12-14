---
title: the checks run in a browser michael does not use
state: researching
created: 2026-11-12
tags: [enhancement]
---

Run the browser suites under Firefox as well as Chromium. Michael's daily browser is LibreWolf, which is Firefox underneath, and the suites launch only Chromium (`checks/lib/mega.mjs`). Twice now a defect lived in that difference.

## why

- **Alt+N, stage 4.** The shortcut never reached the page in his browser. No check could have said so.
- **The line under the dock, 2026-11-12.** After a send, the newest line slid under the input panel in his browser. On the unfixed tree the check passed in Chromium, whose scroll anchoring happened to keep the view pinned. It failed only once the check turned anchoring off by hand with `.main { overflow-anchor: none }`.

The second is the telling one. The check was right and the product was wrong, and the browser under test hid it. Turning one browser behaviour off by hand works when somebody already knows which behaviour matters. Running the browser he uses needs no such knowledge.

## shape to explore

- Playwright drives a Firefox build of its own; the pinned version in `checks/package.json` decides which. `make checks` runs each suite under both, or a second target does, depending on what it costs in time.
- Start with the suites where layout and scrolling carry the meaning: panel and conversation.
- Playwright's Firefox is not LibreWolf. It is the same engine, which is where both defects lived, and it will not catch what LibreWolf's own settings do with a key. Shortcuts still want Michael's confirmation.
- Whether the hand-written `overflow-anchor: none` in the panel suite stays once Firefox runs: it should if the step still fails on an unfixed tree only with it.

## decided alongside

The product does not set `overflow-anchor: none`. Anchoring keeps a reader's place wherever mega does not manage scrolling itself: rows appearing above the view when native events are switched on, an action group above the view opening or closing, content settling as it renders. Turning it off to make browsers agree would make each behave like the least helpful one.

## the browser is librewolf

Corrected by Michael on 2026-11-14: his browser is LibreWolf, not Zen as this card and several journal entries said. That matters beyond the name. LibreWolf ships hardened defaults, and as far as the planning agent knows that includes Firefox's resist-fingerprinting mode, which a page can feel: the time zone is reported as UTC, the colour scheme as light whatever the desktop says, timers are coarser, and some keyboard details are masked. None of this has been checked against his own settings, which he may have changed.

So when this card is worked: find out which of those his LibreWolf has on, and run Playwright's Firefox with the same preferences set, `privacy.resistFingerprinting` first among them. A plain Firefox run would be closer than Chromium and still not his browser.

## four more handoffs, 2026-12-08

"types and working contexts", "a name is optional" and "a filter in the side panel" (cards closed on 2026-12-14), with "archive a conversation" (a card closed on 2026-12-08) before them, each ended with the same line: not seen by any gate, Michael's browser. Each changed how the side panel is laid out at 200px.

One thing in them could only be settled by hand. The filter's key was first proposed as Ctrl+;, which GNOME takes for its emoji picker, and Michael chose Ctrl+\`, and confirmed it in LibreWolf himself. A suite in Chromium says nothing about which keys his browser and his desktop pass to the page.

## a first piece, 2026-12-10: three steps in LibreWolf itself

Noted by the planning agent. The handoff for "the working mark is an infinity" (a card closed on 2026-12-14) added `checks/lib/working-mark-gecko.mjs`, which the rail suite calls when `MEGA_CHECK_GECKODRIVER` names a geckodriver, with `MEGA_CHECK_GECKO_BINARY` naming the browser. It was not planned on either card. Michael, asked whether it stays: "if the librewolf check can serve the ... card, i agree we can keep it?" It serves this card in part.

- **What it gives.**
  - **A way to the browser itself.** It drives the LibreWolf binary, headless, on a scratch profile, through geckodriver. The shape above runs Playwright's own Firefox, which this card already says is not LibreWolf.
  - **One of his browser's settings, found by running it.** With LibreWolf's fingerprinting resistance on, the page is told that motion is not reduced whatever the desktop says. The step that checks reduced motion turns `privacy.resistFingerprinting` off in its scratch profile to see the preference at all. So in LibreWolf as shipped, nothing mega does for reduced motion is ever seen.
- **What it does not give.** The suites are written against Playwright, and this is a client of its own, about ninety lines speaking WebDriver, that runs only steps written for it. It does not run the panel or the conversation suite, where both defects under "why" lived.
- **So the open question here has a third answer to weigh:** Playwright's Firefox, which runs the suites as they are and is not his browser; geckodriver, which is his browser and runs only new steps; or Playwright driving LibreWolf, which has not been looked into.

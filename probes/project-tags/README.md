# Project tags: the key and the first line

Two questions `project-tags` asked before its page was built, on 2026-12-08. Michael's rulings on them are on the card and in that day's journal.

`probe.mjs` runs against a scratch mega through the checks' own library, on the checks' port, with its scratch in `<checks root>/project-tags-probe`, against the committed fakes. Run it from the repository's root as the checks are run, after `make checks` has built the binary:

```sh
MEGA_CHECKS_DIR=/tmp/mega-checks MEGA_CHECK_BIN=/tmp/mega-checks/mega node probes/project-tags/probe.mjs
```

It has two parts:

- **keys.** Whether the checks' Chromium hands the page Ctrl+| (Ctrl and Shift with the physical `Backslash` key) and Ctrl+\ from the page, from the reply box and from the rail, and whether either types into a draft. It listens on the window in the capture phase and prints what arrives. On 2026-12-08 both arrived everywhere, Ctrl+| as code `Backslash` with key `|`, and the draft was untouched.
- **width.** Whether the side panel's first line holds the "Needs you" heading and a glyph button with a word at 200px, 220px and the default 280px. The button is a stand-in made from the page's own classes, since the control did not exist yet: first with the page's styles as they were, then with one way of giving way, where the heading never wraps, the "+N" is kept, and the first tag's name takes what room is left. On 2026-12-08, at 200px, "Needs you (12)" took 101 of 171px and a button with "music +1" 86, so the heading and the word each wrapped to two lines, at 220px too; 280px fit.

The built control is measured by the side suite's 200px step, which supersedes the stand-in.

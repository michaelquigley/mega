# The side tree's row, at true size

How a conversation's row fits a name, its types and its working contexts at the side panel's narrowest, 200px. It was drawn for `conversation-metadata` on 2026-12-05, when Michael chose the row, and it is the picture `types-and-working-contexts` builds to.

`sketch.py DIR`, from the repository's root after `make`, writes `row-light.png` and `row-dark.png` into DIR: one project of six conversations at 200px, 280px and 400px, with the built stylesheet and fonts from `ui/dist` and the pinned Material icons. It starts no mega. It drives the headless Chromium that `make checks-browser` installs, which is not LibreWolf, so a width may differ by a character.

The row's rules in the sketch are the sketch's own. Once the row is built, the page's are in `ui/src/index.css`, and where they differ the page is right.

## 2026-12-05, what was measured

- **A row has about 100px after its mark at 200px:** the panel's padding, the row's indent of 45px and the mark take the rest. That is 13 characters of the mono face at 12px, or eight to ten of a name once a turn's time and a type share its line.
- **Five rows were drawn.** A tag for each type and context on one line leaves no name at any width. A second line with the types spelled out reads "implementatio…" at 200px and shows no context, so two implementers read the same. Three held: a line of contexts on every row; one line with the contexts off the row; and a line of contexts only for what the name does not already say, which Michael chose.
- **Six sets of glyphs were drawn at 14px.** `build`, `lightbulb`, `format_list_bulleted`, `edit` and `code` hold their shape. `architecture`, `checklist`, `draw`, `map` and `route` go thin or muddy, and `construction` and `handyman` read as a cross. Michael chose `lightbulb`, `format_list_bulleted` and `build`.
- **A glyph is 14px where a letter is 7px,** so each type takes a character or two from the name at 200px.

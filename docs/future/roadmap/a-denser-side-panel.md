---
title: a denser side panel
state: evaluating
created: 2026-12-08
tags: [enhancement]
---

Look at the side panel as a whole for where small, dense controls fit, before more of them arrive one at a time.

**Where this stands, 2026-12-10.** The first handoff and its round, the colours, the star and the icons' tone, are built and committed in `b27d2cf`. What is left is the third handoff, the rest of the pass. The stale page and the tree it waited for are committed, in `c5e343a` and `30c0e45`, and its plan was made over for them on 2026-12-10.

## what Michael said

On 2026-12-08, of where the tag control for `project-tags` should go: "ideally the tag controls would be small, possibly a pop-out. we're going to be adding more controls and more functionality to the side panel as time goes on, so we may want to start thinking about more and denser user interface components here."

On 2026-12-09, asked which of the panel's narrowing controls he reaches for, he said what the card is for instead: "i just want it to feel slightly more "desktop user interface" and slightly less "web app". the side panel isn't quite refined enough for how good of an application mega is becoming."

## what reads as a web page today

Read from the code by the planning agent on 2026-12-09, as a list to choose from. Nothing here is ruled.

- **How it looks:**
  - a row is 29px tall, at 15px text with a line height of 1.5, where a desktop tree's row is 22px to 24px;
  - every control is a bordered box: Register, the tags control, each type toggle and the footer's five buttons;
  - the filter is a full-size form field;
  - the sections are 20px apart, inside 14px of padding.
- **How it behaves:**
  - the panel's labels can be selected as text, by a drag or a double click (`user-select` is off only during a reorder);
  - every button shows the pointing hand (`cursor: pointer` on `button`);
  - the arrow keys do not move through the tree, where each row is a button reached by Tab;
  - the scroll bars are the browser's own;
  - a right click opens the browser's menu.
- **Not on the list:** the serif face, and the marks. They are mega's own, and not what makes it read as a page.

## the pass, 2026-12-09

Asked for an application whose side panel has the feel he means, Michael: "i don't. i think your pass to make this feel more desktop like will probably get us a good bit of the way there... now that you pointed it out, the boxed buttons has a lot to do with it." So the pass works from the plain conventions of a desktop tree, and takes the list above.

The starting positions are the planning agent's, told to Michael the same day, and his to move after trying them in his browser:

- **Controls are flat.** No border and no fill at rest, a wash under the pointer, and the pressed look kept for a toggle that is on, since a type or a tag that is pressed has to show.
- **A row is 24px,** at the text size it has, by its line height and padding.
- **The filter is a compact field,** the height of a row.
- **Sections sit closer,** about 12px apart inside about 10px of padding.
- **Labels do not select as text, and buttons keep the arrow.**
- **The tree is one stop for Tab.** Up and down move between its rows, left and right fold and unfold, and Enter opens.
- **The scroll bars are thin,** by the standard properties his browser reads.

Added by Michael on 2026-12-09, from his own panel: "the icons in general are too muted, and the type indicator isn't vertically aligned with the rest of its row. i really dislike the starred color."

- **Icons take the text colour.** Today the fold control, the star, the filter's toggles, the type glyphs and the left-off arrow are all filled with `--muted`. Flat controls have no box to carry them, and under a working context's heading the type glyphs are what a row leads with, so muted is wrong for both.
- **The type glyphs sit on the row's centre.** They sit about 2px high today. The likely cause, read from the CSS and not yet confirmed in a build: `.type-glyph` is a plain span around an inline icon, so the icon rests on the text's baseline inside it with the descender's room beneath, where the left-off arrow, which is `inline-flex`, sits true.
- **The star has no colour of its own.** It is filled in the text colour when the project is starred, and an outline under the pointer when it is not. Today it is `--notice-line`, the colour of a request's mark and of the needs-you count, so eight stars share a colour with the one mark that means someone is waiting on him. What colour it takes is a starting position.

None of the three depends on the tree's shape, so they need not wait for it.

Also his, the same day: "i also think the dark mode side panel colors stay the same whether mega is in light mode or dark mode. light/dark should really only effect the conversation panel?" Read as: the side panel and the rail are always in the dark palette, and the palette's toggle changes everything else.

- **To try, not ruled.** The planning agent's view, told to him: worth trying, since the marks and the rail's ring read stronger on dark, and it is a matter of taste that only his browser settles. A dark panel beside a light page is also how many web dashboards look, so it does not by itself make mega read as a desktop application.
- **What it would take.** Every colour is a `light-dark()` pair resolved by `color-scheme` (`ui/src/index.css`), and none is a registered property, so `color-scheme: dark` on the side panel should turn the whole panel. Not confirmed in a build or in his browser.
- **What goes with it.** The pop-outs and the build's panel are inside the side panel and would be dark over a light page. The dialogs are the page's.
- **What it costs.** An operator who chose the light palette for a bright room no longer has a light panel. The README's picture and the checks that read the panel's colours in each palette change.

Then, the same day: "or... i could be talked into keeping a light mode side panel... but the colors are too washed out in the light version of the side panel right now." So the dark panel was an answer to a fault in the light palette, and the fault is what the pass takes. Ruled, shown the table below: "yes.. let's keep the light panel and fix the light palette, setting aside the always-dark panel idea."

- **The light palette is weaker than the dark one at every signal the panel has.** Contrast against the panel's own background, worked out from the palette in `ui/src/index.css` on 2026-12-09:

  | | light | dark | | --- | --- | --- | | the selected row | 1.08 | 1.33 | | a request's mark, the star and the count (`--notice-line`) | 1.66 | 3.42 | | the idle dot | 1.80 | 2.21 | | the live dot | 4.02 | 8.47 | | icons, working contexts and headings (`--muted`) | 4.60 | 5.43 | | borders (`--line`) | 1.24 | 1.35 | | the panel against the page | 1.07 | 1.10 |

- **The starting position: in the light palette, each of these has at least the contrast it has in the dark one.** The selected row and the request's mark are the furthest off, and the request's mark is the one that says someone is waiting on him.
- **The palette is the page's, not the panel's.** A retuned `--selected` or `--notice-line` shows in the conversation pane too, so the pane is looked at in the same pass.

What it leaves out:

- **The conversation pane and the dialogs.** The pass is the side panel and the rail, one surface. Whether the input panel's controls want the same is a later look.
- **A row's own menu on a right click,** which is new functionality and gets a card of its own.

## the first handoff, 2026-12-09: the colours

Planned with `the-collapsed-side-panel-is-useless`, as one handoff, the rail and the colours. That card says how the batch is run; this one holds its own part. The rest of the pass, the flat controls, the row's height, the filter, the spacing, what selects, the pointer and the arrow keys, waits for the tree on `group-the-side-panel-by-working-context`, since it restyles rows whose shape that changes.

### what changes

- **The light palette, in `ui/src/index.css`.** For each signal in the table above, the light value is changed until its contrast against the light `--panel` is at least what the dark value has against the dark `--panel`. The dark palette is not touched. The values are the implementer's to propose, and Michael's to move.
- **Icons take the text colour:** the fold control, the filter's toggles, the type glyphs and the left-off arrow. The type glyphs are one representation, so they change in the header and on the project's page too. A working context's name stays muted: it is a label in words, not an icon.
- **The star is filled in the text colour when the project is starred,** and is an outline under the pointer or with focus when it is not, as today. It no longer takes `--notice-line`.
- **The type glyphs sit on the row's centre.** Confirm the cause in a build before fixing it.
- **Waiting on him has a colour of its own,** apart from the notices' yellow. Michael, of the gold made deep enough to meet the rule: "the fixed version of the light still has that horrid transparent yellow color... it's like this horrible brown in practice. that color has to be fixed for something more fun... like a bright green or something." A yellow dark enough to show on a light panel is a brown, so the hue has to change. A new variable, used by a request's mark, the needs-you count and a request's segment on the rail; the notices, their boxes and borders, keep `--notice-bg` and `--notice-line`. Picked from the sketch, over violet, orange and green: "i think magenta is the winner. looks so much better in both light and dark modes." As he saw it: `#d6336c` in light, 3.97 against the panel, and `#f783ac` in dark, 6.50. The planning agent had offered violet, and green was set aside as the colour of live idle.
- **The needs-you count is a solid badge** in that colour while it counts something, on the rail and wherever else it is drawn in the notice colours today, with no pale fill.
- **The scroll bars sit at the panel's edge, thin and quiet.** Michael: "i _hate_ the scrollbar on the side panel. it's vertically in the wrong spot... it needs to be closer to the right edge of the panel... and i think it's also the wrong color... it's too dominant." Today the regions that scroll, the projects and the needs-you list, are inside the panel's 14px of padding, so their bars stand that far in from its edge, in the browser's own colours. The regions reach the panel's right edge, and the bars are thin and in a faded grey on no track (`scrollbar-width`, `scrollbar-color`).
- **The working mark is drawn anew,** everywhere it shows: a conversation's mark and a project's in the side panel and on the project's page, the activity line under a conversation, and a tool's row while it runs (`.mark-running` and `.spinner`, one drawing). Michael, 2026-12-09: "i also _hate_ the current activity spinners... they come off as very dated to me. we need something more modern." Picked from the sketch named below, the same day: "i like `D`'s pulse." It is a dot in the accent that breathes, with a ring leaving it and fading, about 1.6 seconds a breath; still, it is the dot inside a ring. The rail's ring breathes in the same time, so the two are one vocabulary.
  - **What it has to hold:** told from unread and from live idle at 11px, while moving and while still; a still form for a stale page and for reduced motion, as today's half-filled ring is; and the muted form for work that is only background jobs.

### the sketch

A throwaway page, `marks.html`, made by the planning agent on 2026-12-09 in scratch and shown to Michael: four drawings of the working mark, the ring, the colours offered for waiting on him, the scroll bar as it is and at the panel's edge, and the light palette as it is beside the values below. It is not mega's code and is not kept. What he picks is written here in words.

The light values it shows, each meeting the rule above against `--panel`, as a starting position: `--selected` `#c3d2db`, `--muted` `#615f58`, `--line` `#d1cec5`, and the idle dot at 55% of the muted grey. `--live` by the rule would be `#0b4e22`, close to black; the sketch stops at `#0f6d30`, 5.56 where the dark palette has 8.47, and that one exception is Michael's to rule on.

What he picked, as the sketch drew it, so that what is built is what he saw:

```css
/* the pulse, in an 11px box: a dot that breathes, and a ring leaving it */
.working::before { animation: breathe 1.6s ease-in-out infinite; background: var(--accent); border-radius: 50%; content: ''; inset: 2.5px; position: absolute; }
.working::after  { animation: ping 1.6s ease-out infinite; border: 1.5px solid var(--accent); border-radius: 50%; content: ''; inset: 0; position: absolute; }
@keyframes breathe { 0%, 100% { transform: scale(.75); } 50% { transform: scale(1.1); } }
@keyframes ping { 0% { opacity: .9; transform: scale(.45); } 100% { opacity: 0; transform: scale(1.25); } }
/* still: no animation, the ring shown whole at .8 around the dot */
```

- **The pulse's low point is lifted,** ruled on 2026-12-10 from the implementer's first return: at the bottom of a breath the working dot was about the size of the idle dot, with only its colour to tell them apart. "agreed." How far is the implementer's to show.
- **The rail's ring:** 22px across, a 3px stroke on a radius of 8.5px, about 3px between segments, and one unbroken ring for a single segment. A working segment's opacity goes from .35 to 1 and back in 1.6 seconds. Still, it is dashes about 2px long.
- **The scroll bar:** the region reaching the panel's edge, `scrollbar-width: thin`, and a thumb of the muted grey at 40% on a transparent track.

### what does not change

What any mark means, and the shape of every mark but the working one. The dark palette. The serif and mono faces. Anything the service holds or sends.

### to bring back, not decide

- **Magenta beside the error's colour in the dark palette,** `#f783ac` and `#e58a7f`, on the rail's ring, where a segment has a colour and no shape. Show a request's segment next to an error's, and say whether they can be told apart.
- **Answered on 2026-12-10, for the prompts:** his own prompts in the conversation are drawn in `--selected`, and the retuned value makes them darker. Michael, shown both: "the background is just a little bit darker... i don't think there's a problem with that." They take the new value, with no colour of their own.
- **What the retuned light palette does to the conversation pane,** where `--selected` and `--line` are also used: a pressed control, the request cards, every border. If something there reads worse, say so with a screenshot before choosing between the two.

### how it is shown

In the side suite:

- each signal in the table, read from the page in each palette, with the light contrast at least the dark;
- the fold control, a filter toggle, a type glyph and the left-off arrow in the text colour, in each palette;
- a starred project's star filled and in the text colour, and an unstarred one's shown only under the pointer or with focus;
- a type glyph's centre within a pixel of its title's, at 280px and at 200px;
- a request's mark, the count and a request's segment in the new colour, and a notice's box as it was;
- the projects' scroll bar within a pixel or two of the panel's right edge, thin, by its computed style;
- the working mark: on a conversation's row, a project's row, the activity line and a running tool's row; not the shape of unread or of live idle; and still, in its still form, on a stale page and under reduced motion.

And the README's picture made again (`make readme-image`), since it shows the panel in the light palette.

## a round on the first handoff, 2026-12-10: the star and the icons' tone

Michael, with the first handoff built and not yet committed: "the "favorite stars" in the favorite section... they clutter up the side panel, so i'm wondering if maybe we don't show those, and we move that onto the project page? also, i think the icons may be too bold now." Slotted by the planning agent as one more round on the first handoff, before it is committed: both are on its surface and in its files, neither waits on the tree, and the star it restyled would otherwise be committed and then removed.

### what changes

- **The side tree has no star.** Not on a starred project's row, where the starred group already says it, and not under the pointer on any other, since a tree that could star and not unstar would be half a control. The starred group, its place at the head of the tree and its rule stay as they are.
- **The project's page has the star.** A toggle at the head of the page, by the project's name, saved at once as the tree's was, through the same call (`starProject`). A refusal is said on the page. The project's page has no star control today.
- **Icons take a tone of their own, between the muted grey and the text.** Muted was too faint for him and the text colour too heavy. A new variable, as a starting position halfway between the two: `#42413c` in light, 8.8 against the panel, and `#c0beb6` in dark, 8.3. It is used by what the first handoff moved to the text colour: the fold control, the filter's toggles, the type glyphs and the left-off arrow.

### what it costs, told to Michael

- Starring a project is two presses, its page and then the star, where it was one in the tree.

### how it is shown

In the side suite, which stars projects through the tree's control today: no star control in the tree, in either group; the page's toggle starring and unstarring, the tree's groups and the rail following in a second browser from the stream alone; a refused star said on the page; and the icons in the new tone in each palette, told from both the muted grey and the text.

### how it is run

As the first handoff, by `the-collapsed-side-panel-is-useless`, including the two working rules added on 2026-12-10: a fix covers its kind, and the guide is swept for the star and for the icons' colour before the review. The changelog's entry for the light palette is reworded for the icons, and starring gets a `CHANGE` of its own.

## the third handoff: the rest of the pass

Planned on 2026-12-09 and made over on 2026-12-10, after the tree was committed in `30c0e45`, since the plan was written before the tree had its headings, before the star left it and before the scroll bars were done. It is next, and the last of the side panel's handoffs. Michael, of the order: "you order that work however makes the most sense. i just want to get it all handled in this context."

### what changes

All on the page, in the side panel and the rail.

- **Controls are flat:** Register, the tags control, the filter's toggles, the footer's buttons and the rail's. No border and no fill at rest, and a wash under the pointer and with focus. A toggle that is on keeps a pressed look. The focus ring stays.
- **A row is 24px,** a project's and a conversation's, at the text size it has, and a working context's heading is no taller.
- **The filter is a compact field,** a row's height.
- **Sections sit about 12px apart, inside about 10px of padding.** The regions that scroll still reach the panel's right edge, as the first handoff left them.
- **The panel's labels do not select as text,** and its buttons keep the arrow. A draft in the filter's box still selects.
- **The tree takes the keyboard as a tree.** It is one stop for Tab. Up and Down move between the rows in view, a project's and a conversation's; Home and End go to the first and the last; Right unfolds a project or goes into it; Left goes from a conversation to its project, or folds a project; and Enter or Space opens the row. The needs-you list takes Up and Down the same way.
  - **A heading is not a stop.** It is not a control, so the keys pass over it. A conversation under two headings is two rows and two stops.
  - **Moving never opens.** Opening a conversation acknowledges its output (Attention, in the guide), so only Enter, Space or a click does it.
- **The left-off arrow is not shown in a project with one active conversation,** where it says nothing. The planning agent's call, told to Michael on 2026-12-09 from his own panel, where five of six arrows were on a project's only row. A conversation under two headings shows it on both rows, as it does today.
- **Two things carried from the tree, both at the panel's narrowest:**
  - **In a needs-you row the project's name keeps a few characters.** Since `30c0e45` it gives way before the title, and at 200px, beside a title as long as a roadmap item's name, it is gone altogether.
  - **A heading cut short says its whole name in its title.**

### what does not change

What the panel holds and what each control does. The conversation pane and the dialogs. The shortcuts mega already has. The star, which is on the project's page. Nothing new marks itself on a stale page: the page's bar says it, and the canon has the line.

### to bring back, not decide

- **Whether a flat control can still be told from a label** in his browser, in each palette. Screenshots first.
- **What 24px does at 200px wide,** with the tree's three levels.
- **How the tree shows where the keys are,** apart from the selected row. A desktop tree has both, and they are often not the same row. Say what you would draw.

### how it is shown

- **In the tree's suite,** `checks/tree.mjs`: Tab reaching the tree once; each key above, over a project with unheaded conversations and two headings; a heading never a stop; Down across three projects posting no read, and Enter opening; and the needs-you list's Up and Down.
- **In the side suite:** a row's height and a heading's; no border on a control at rest, and one that is pressed told from one that is not; the filter's height; a drag across the tree selecting no text; the arrow absent on an only row and present with two; the project's name in a needs-you row at 200px; and the panel at 280px and 200px, light and dark, saved as screenshots.

### how it is run

- **The smallest change that does each part.** If a part wants a new mechanism, stop and say so.
- **Starting positions.** The heights, the spacing and what a flat control looks like are Michael's to move after trying them, without a new plan. Show him the panel in screenshots before the gates.
- **The gates:** `make test`, all of `make checks` from a disposable copy on the final tree, and terminus on the working tree. No adapter changes, so no `make e2e`.
- **Findings** by the standing rule in `AGENTS.md`.
- **A fix covers its kind, not only the instances a finding names.** Added on 2026-12-10, from the first handoff, where a fix for three stale comments left a fourth for the next pass, and a fix for the count's name was checked in one of its two forms. Before returning a fix, search the batch's files for the rest of its kind, and check every form of what was fixed.
- **The guide is swept for what the batch changes.** For each thing the batch redraws or moves, search `docs/current/` for its words, its colour and its place before the first review, since the guide says how things look in many scattered sentences and a review finds the missed ones one pass at a time.
- **Not seen by any gate:** which keys LibreWolf and the desktop pass to the page. Michael tries the arrow keys in his own browser.
- **Documents:** the guide's side panel, its shortcuts and the keyboard shortcuts item's list; the checks guide; the README's picture; and a `CHANGE` in the changelog.
- **One handoff,** for Michael to try and commit, with the scratch removed.

### ruled on the first look, 2026-12-10

Michael, shown the panel in screenshots: "The panel is right." Three changes went with it, and the focus ring stays as drawn: inside the row's edge, the row's whole width, where a filled row is the open one.

- **The plan limits and the keyboard shortcuts move to the rail's foot,** beside the build's control, so the rings stand alone. Flat, the plan limits' glyph is a broken ring and read as one more project.
- **A type with no glyph has a thin box around its letter,** so it reads as a glyph and not as text.
- **The project's name in a needs-you row goes altogether where there is no room,** as it did before this batch, and the row's title says it. This takes back the plan's "keeps a few characters", which at 200px cut `structured-editor` to `stru…`.

### added after the handoff, 2026-12-10

Michael, before the commit: "can we break the side panel footer into 3 rows... the first row is the connection state and the host, the second row is control buttons, and the last row is the version... all 3 rows centered?" Then, having seen it: "the top row is the buttons, the middle row is the connection state/hostname, and the last row is the version". Built into the same batch.

## background

Captured by the planning agent while planning `project-tags`.

- **The footer is the dense pattern mega already has:** a row of small buttons, two of which open a pop-out (`PopOut`, for the plan limits and the keyboard shortcuts).
- **`project-tags` starts its twin at the head of the panel:** one small button on the "Needs you" heading's line that opens a pop-out downward.
- **What takes room today:** the filter's box and its type toggles, about 30px above the projects, always; and the needs-you list, up to a third of the panel.
- **Kin:** `the-collapsed-side-panel-is-useless`, which is the same question asked of the rail, and `group-the-side-panel-by-working-context` and `search-over-what-was-said`, each of which would bring a control of its own.

# Ranger in mega: the integration spike

For the interface that shipped and the decisions to revisit with a second tool, see [Hosting a project tool](hosting-a-project-tool.md). The patches and examples below describe the experiment.

This is the spike from the [Ranger in mega](../future/roadmap/ranger-in-mega.md#what-to-try-first) card, run on 2026-12-20. It asked whether Ranger can supply its own interface inside mega while still being developed, built, installed and upgraded on its own. It compared two ways of showing that interface: a JavaScript module and an iframe. Neither product's tree changed. The changes are patches under [`probes/ranger/`](../../probes/ranger/README.md), and one browser check, [`checks/ranger/embed.mjs`](../../checks/ranger/embed.mjs), exercises both approaches.

**Recommendation.** Use the module. mega loads it from the environment's own Ranger and renders it into a shadow root in the main pane. The iframe showed no compelling advantage. On the same scenarios, the module passed everything in Chromium and Firefox. The frame failed two steps in Chromium and three in Firefox. A same-origin frame isolates styles, and the shadow root does that too. To follow mega's palette and shortcuts, the frame needs more of mega's code. To fix its failures, it would need a message protocol between the two documents.

## Revisions and rerunning

- mega `52cd4c3`, the roadmap commit. The card was planned at `3e269b0`. Ranger `5675cf5`.
- Go 1.27.4, Node 24.12.0 and Playwright 1.65.0. Playwright drove Chrome for Testing 158.0.8127.18 and its own Firefox 159.0, build 1572, which stands in for LibreWolf's Gecko.
- Ranger's UI is React 19.2.7 on Vite 8.1.4, and mega's is React 19.3.1 on Vite 8.3.8. Each React runs its own root on the same page, and neither version constrains the other.

```sh
probes/ranger/build.sh                    # clones both at those revisions, patches, builds into $TMPDIR/mega-ranger-spike/bin
node checks/ranger/embed.mjs module       # or frame, or unscoped
RANGER_SPIKE_FIREFOX=<playwright firefox> node checks/ranger/embed.mjs module
```

[`probes/ranger/README.md`](../../probes/ranger/README.md) gives the ports, the scratch layout, the Firefox install and how to change a patch. `make checks` never runs this suite.

## What was built

### Stage 1: through central

The check borrows `combined`'s setup. It runs a signed-in central behind its HTTPS front end, plus `fortyfive` and `twentytwo`, each with a project called `shared` in its own scratch checkout. Each checkout has a v2 roadmap of 41 items: one card says "This card lives on fortyfive", or twentytwo. The other 40 are tagged notes long enough to scroll. Each machine has a loopback `ranger serve` on its checkout.

- **Machine.** A trial route, `GET /api/projects/{id}/ranger/{path...}`, finds the project's checkout and passes the request to the Ranger mapped to it. The trial maps checkouts with `MEGA_SPIKE_RANGER=checkout=url,...`. It passes only an allowlist: the embedded build's files, Ranger's project index and the project's v2 reads.
- **Central.** One more `read` route forwards it over the existing link. It passes the whole query on, where the existing routes pass only the arguments each one names.

The browser addresses only central. It never names a host, a port or a checkout. Results:

- **Each machine answers for itself.** Its own card, its own 41 items and the module, with a JavaScript content type, all came from the machine that owns the project.
- **Refused:** attachments under `/roadmap/` and `/future/`, the v1 board, a path that climbs, a POST, and a project the machine does not have (`404`). The route also answers `ranger_unavailable` for a project with no Ranger mapped and `ranger_not_answering` when its Ranger is down. The check does not exercise those two.
- **Cutting twentytwo's link.** Once central notices, after 30 to 45 seconds, a fresh read there is `503 environment_not_live`. fortyfive keeps answering. After the link is restored, twentytwo answers again.

### Ranger's side, shared by both views

The patch changes 14 files, +304 −56. Ranger's vitest suite (155 tests) and `go test ./...` pass on it. The check runs its search scenario against standalone Ranger first, and standalone works as before.

- **`where.ts`** is new. It is the one place that reads the address.
  - Standalone, Ranger's route is the path, as today.
  - Embedded, the route is the host's fragment after a prefix the host gives, without the project. For example, `#/r/<id>/search?q=lantern&tag=beacon`.
  - When the fragment belongs to the host, `here()` is null. Ranger keeps its last route and drops navigation.
  - The server base comes from the chunk's own URL (`new URL('../', import.meta.url)`), so API, attachment and markdown links work under any prefix. The host passes no base.
- **`nav.ts`, `api.ts`, `markdown.ts` and `V2ItemPage.tsx`** go through `where.ts`.
- **`V2Shell` embedded** skips the project index, the title, the header mark and the project selector. It fills its box instead of the viewport.
- **`style.css`** holds the faces as variables. An embedded rule maps Ranger's lane, card, line, dim and dirty colours and its faces to mega's names: `--bg`, `--panel`, `--text`, `--muted`, `--line`, `--accent`, `--error`, `--serif` and `--mono`. Ranger's own values are the fallbacks.
- **A second Vite build** writes into `dist/embed/`, with relative URLs, hashed entries and a `manifest.json`. Ranger's Go server serves it unchanged from its embedded `dist`.

### The module

- **Ranger: `embed.tsx`, 53 lines.** `mount(element, {hashPrefix})` takes the project from Ranger's index and attaches a shadow root. It adopts Ranger's stylesheet there, renders into a React root of Ranger's own and returns `unmount`.
- **mega** reads the manifest and imports `<base>embed/<entry>` with a dynamic `import()`, then mounts it. Palette and faces reach Ranger by inheritance through the shadow host. Ctrl chords bubble out of the shadow root to mega's window handlers as they are.

### The frame

- **Ranger: `frame.html` and `frame.tsx`, 37 lines.** The same embedded view in a page of its own, with its route in the frame's own fragment.
- **mega** puts `<base>embed/frame.html#/` in an iframe. On load, mega:
  - copies the nine variables and `color-scheme` onto the frame's root, and copies them again when an observer sees mega's palette change;
  - copies mega's `@font-face` rules into the frame;
  - forwards Ctrl chords from the frame to mega's window as synthetic events.

### mega's side, shared by both

The patch changes 10 files, +342 −6.

- The machine route and central's route, about 100 lines of Go.
- A `ranger` selection in the address, `#/r/<id>`, with Ranger's route after it. A glyph on each project row opens the project's last place in Ranger.
- One pane per project opened, in the main pane. It stays mounted while hidden (`display: none`).
- On each showing, the pane reads the manifest again and remounts on a new build.
- Focus memory. Whatever had the keys in Ranger gets them back when Ranger is shown.
- `RangerPane.tsx` is 174 lines: about 75 shared, 35 for the module only and 55 for the frame only.

A third mode, `unscoped`, mounts the module with its stylesheet in mega's document instead of a shadow root. It shows what the isolation buys.

## Results

One check runs the same steps for each approach. Each run starts on build A with a fake request waiting on twentytwo.

| Run | Steps | Failed |
|---|---|---|
| module, Chromium | 82 | 0 |
| frame, Chromium | 82 | 2 |
| module, Firefox | 83 | 0 |
| frame, Firefox | 83 | 3 |
| unscoped, Chromium | 39 | 1, its intended evidence; it stops there |

| Scenario | Module | Frame |
|---|---|---|
| Search by word and tag: 20 results, a list that scrolls | yes | yes |
| Back once from the item | Query and tag kept. The list position is lost (700 px to 0), as in standalone Ranger, where each surface remounts with its own scroll element. | same |
| Ctrl+/ with the cursor in the edit | Reaches twentytwo's request, heard once. Native bubbling. | Heard once, through mega's forwarder. |
| Return to Ranger: edit text, cursor, focus | kept | kept |
| Return to Ranger: the editor's scroll (300 px) | kept in both browsers | kept in Chromium. Firefox resets it to 0 in a hidden frame. |
| Reply draft in mega | kept | kept |
| Back after switching | Ranger with the edit open, then the conversation, and Forward returns | same |
| Back into Ranger's own history, item to search | The editor unmounts and its draft is lost, as standalone. | same |
| The address and a second tab | `#/r/<id>/i/note-25`. A second tab opens note 25. | `#/r/<id>` only. A second tab opens the roadmap. **Fails.** |
| A link followed while Ranger is hidden | Ignored, and Back still returns to Ranger. | The frame pushes a joint-history entry. Back from the conversation moves the hidden frame, and mega stays put. **Fails.** |
| Tab title | mega's. Ranger skips setting it when embedded. | mega's. The frame's title never reaches the tab. |
| Light and dark palettes, rail open and folded | Ranger's background and text equal mega's, by inheritance. | Equal, by copying and observing. |
| Ctrl+' from inside the editor | Folds the rail. Ranger widens to 1236 px. | same |
| Hidden polling | Keeps reading through central, 4 reads in 4.5 s on the item page. | Keeps reading, 2 reads on the queue. |
| Build B on fortyfive, reopened in the same tab | B's mark and styles, with no stale A styles. One poller. Ctrl+/ heard once. twentytwo is still on A and reads its own card. fortyfive returns where it was. | same |

The card discards the edit before the replacement, so scenario 3 loses nothing. A replacement remounts Ranger and drops unsaved edits, as the settled decision allows.

**Unscoped breaks mega.** Both applications use `.app`, so mega's page grid becomes Ranger's flex column, and the side panel collapses to a strip above Ranger. Ranger's `:root` palette and `color-scheme: light` replace mega's. mega's `h2` rule uppercases Ranger's lane headings, and mega's button rules restyle Ranger's buttons. Both already share the variable names, so a naming convention would not fix this. The shadow root does.

## Limitations and integration costs

- **The shadow root changes lookups.** `document.activeElement` is the host. mega's focus memory reads `shadowRoot.activeElement` instead, and Ranger's id lookups go through `find()`. Anything Ranger renders into `document.body` lands outside the shadow root without Ranger's styles, such as a portal or a drag overlay. The v2 surfaces tried here have none. The v1 board was not tried.
- **Firefox drops a hidden frame's textarea scroll.** A frame hidden with `display: none` loses the textarea's scroll position, which Chromium keeps. The module keeps it in both browsers.
- **A hidden view keeps polling.** Both approaches keep Ranger's 2-second poll running through central while hidden. Production needs Ranger to know it is hidden.
- **Download size.** The module's main chunk is 470 KB, 141 KB gzipped. Each project opened downloads it once per page load: central answers every request `no-store`, and the link passes it uncompressed. Hashed file names could be cached as immutable.
- **Opening a Ranger link in a new tab** (reasoned, not tried). Ranger's hrefs are route paths, `/p/shared/...`. Middle-clicking one opens mega on central with nothing selected. `where.ts` already has `addressOf` for rendering hrefs as mega addresses.
- **Attachments under central's origin.** An HTML or SVG attachment opened there would run with the signed-in session. It needs a `Content-Security-Policy: sandbox` or a download disposition when attachments are carried. This holds for both approaches, because a same-origin frame shares the origin.
- **Not tried:** the v1 board, writes and conflict detection on save, a broken checkout beside a working one, and a Ranger error at render time.

## What each approach asks us to maintain

**The module** rests on a small, explicit contract:

- the manifest key of the entry;
- `mount(element, {hashPrefix})`, returning `unmount`;
- Ranger's route in the fragment after the prefix;
- the nine variable names.

Ranger keeps address reads in `where.ts`, element lookups in `find()` and its styles in the shadow sheet. It must not swallow mega's Ctrl chords. mega keeps the pane, its focus memory and the route allowlist. Ranger's code runs in mega's realm, so a fault in it can affect mega's page. The trust decision accepts that.

**The frame** needs the same seam in Ranger, because the frame page is the same embedded view. mega carries the palette copy, the font copy and the key forwarder, and each grows with every new variable, face or shortcut. Passing the two failures would need a message protocol on top. The frame would report its route into mega's address, mega would tell it where to go, and the frame would refuse navigation while hidden. That is the module's address contract plus a transport. A same-origin frame shares mega's origin and session, so under the trust decision it isolates no more than the module does. A sandboxed frame would lose central's cookie and need its own authentication (reasoned, not tried).

## Recommendation and the first production change

Use the module in a shadow root. It passed every scenario in both browsers with less code in mega. It keeps Ranger's place in mega's address and leaves the history mega's. The frame's advantages are a separate realm and a separate title. Neither prevented a demonstrated problem, and the frame added three failures.

The smallest useful first change is in Ranger. It makes the embedded module a supported entry, with tests:

- `where.ts` and the code that goes through it;
- the embedded `V2Shell` and styles, and the faces as variables;
- `embed.tsx` with the shadow root only;
- the second build and its manifest.

Leave out the frame entry and the unscoped path. Standalone Ranger keeps working as it does. In the spike this is about 250 lines. Landing it before Ranger's current v2 work moves on means new navigation is written through `where.ts` from the start. That work touches search, the shell and the API, so this change rebases onto it.

mega's first change follows:

- Ranger enabled per environment in `mega.yaml`;
- one Ranger run by mega for the environment's registered projects;
- the machine route and central's read route;
- the glyph and the pane, with focus memory and the build check.

## Decisions for Michael

1. **The module over the iframe.** Recommended, as above.
2. **The address contract.** Ranger's route lives in mega's fragment after `#/r/<id>`. Ranger ignores navigation while the fragment is not its own. Recommended. It is what made the second tab, Back and hidden navigation work.
3. **How Ranger learns it is hidden.** Either mega calls `hidden(true|false)` on the mount handle, or Ranger checks `element.checkVisibility()` before each poll, which adds nothing to the contract. Neither was tried. I lean to `checkVisibility()`.
4. **The shape of one Ranger per environment.** Ranger's `daemon` already serves a configured set of projects and re-reads its config per request. It reads a fixed path, `~/.config/ranger/config.yaml`, runs as a tray application and names projects by unique slugs. mega needs a headless form that serves a config mega writes. The machine route must then confine each project's reads to its own Ranger name, and `mount` must be told that name. The spike's Rangers served one project each and took the index's default.
5. **One module URL per project.** Each project loads from `/api/projects/{id}/ranger/`, so each gets its own module instance. The spike's `where.ts` keeps its state at module level and relies on that. One URL per environment would share an instance, and the state would move into the mount. I recommend per project. It costs one download per project opened.
6. **Writes in mega's first change.** Either carry Ranger's edits through central's command rules from the start, or ship reading first. Reading first leaves Ranger's Save failing unless the embedded view hides editing. The card suggests reading an item first, then moving one card.

The attachment sandbox and caching the hashed build can wait until attachments are carried and the download shows up in use.

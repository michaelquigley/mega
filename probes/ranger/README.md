# Ranger in mega, the integration spike

The material behind [the spike's report](../../docs/research/ranger-in-mega.md). Ranger and the changes mega made to embed it live here as patches against committed revisions, so that neither working tree carries them. The browser check is [`checks/ranger/embed.mjs`](../../checks/ranger/embed.mjs).

| File | What it is |
|---|---|
| `build.sh` | Clones mega and Ranger at the spike's revisions, applies the patches and builds `mega`, `ranger-a` and `ranger-b` into scratch. |
| `ranger-embed.patch` | Ranger at `5675cf5`: `where.ts` (where Ranger's server is, and where its route lives), the module entry (`embed.tsx`), the frame entry (`frame.html`, `frame.tsx`), an embedded mode for `V2Shell`, the faces as variables, the embedded styles and a second Vite build into `dist/embed/` with a manifest. |
| `ranger-build-b.patch` | On top of the above: a visibly different build, with a red "build B" beside the surface links and a wavy underline under the current one. |
| `mega-spike.patch` | mega at `52cd4c3`: the machine's trial route (`GET /api/projects/{id}/ranger/{path...}`, mapped by `MEGA_SPIKE_RANGER`), central's read route for it, a `ranger` selection in the address (`#/r/<id>/...`), the trial pane (`RangerPane.tsx`) and a glyph on each project row. |

## Rerunning

```sh
probes/ranger/build.sh                       # once; builds into $TMPDIR/mega-ranger-spike/bin
node checks/ranger/embed.mjs module          # Ranger's module entry in a shadow root
node checks/ranger/embed.mjs frame           # Ranger's frame page in an iframe
node checks/ranger/embed.mjs unscoped        # the module with its styles in mega's document
```

Each run starts its own central, front end, relay and two machines on the ports above `MEGA_CHECK_PORT` (default 18570, so 18571 to 18577), with two loopback `ranger serve` processes on the last two. Its scratch is `$MEGA_CHECKS_DIR/ranger-<approach>/` (default `$TMPDIR/mega-ranger-checks`), with screenshots under `shots/`. Lines marked `OBSERVED` are measurements the report quotes rather than pass/fail steps. A run takes about two minutes, most of it waiting for central to notice the cut link.

`RANGER_SPIKE_BIN` names another directory of builds. `RANGER_SPIKE_FIREFOX` names a Firefox build Playwright can drive, to run the pages in Gecko, as the operator's LibreWolf is. Playwright drives only its own patched Firefox, so install one into scratch, leaving Playwright's shared cache alone:

```sh
(cd checks && PLAYWRIGHT_BROWSERS_PATH=${TMPDIR:-/tmp}/mega-ranger-spike/pw npx playwright install firefox)
RANGER_SPIKE_FIREFOX=${TMPDIR:-/tmp}/mega-ranger-spike/pw/firefox-1572/firefox/firefox node checks/ranger/embed.mjs module
```

`make checks` never runs this suite: the runner takes only the files directly in `checks/`, and it needs the spike's patched builds.

## The managed Ranger, with the real binary

`managed.sh` is not part of the spike. It checks the Ranger mega runs (stage 1 of the card, [Ranger](../../docs/current/mega.md#ranger)) against the real `ranger`, where `checks/ranger.mjs` uses a fake. It exports the sibling checkout's `HEAD` (or `RANGER_SRC`'s) into scratch, copies in that checkout's built `ui/dist`, and builds it there twice, stamped `v0.1.98-probe` and `v0.1.99-probe`, leaving the checkout as it was. A scratch mega on `127.0.0.1:18620` (`MEGA_PROBE_PORT`) with Ranger enabled then registers two disposable checkouts with a v1 roadmap each. It checks that the first starts Ranger and the second reaches Ranger's index with no restart, that beta's board comes from beta's checkout, that Restart answers the other build and replaces the process, that Start leaves a running Ranger alone, and that mega's orderly stop leaves no Ranger running.

```sh
probes/ranger/managed.sh                     # scratch in $TMPDIR/mega-ranger-managed, or under the first argument
```

## The transport, with the real binary

`checks/ranger/transport.mjs` checks stage 2 of the card, a project's Ranger namespace locally and through central, against the real `ranger`, which it builds into its scratch from the sibling checkout's `HEAD`. [`checks/README.md`](../../checks/README.md) says what it covers. It takes a Firefox installed as above through `RANGER_TRANSPORT_FIREFOX`:

```sh
node checks/ranger/transport.mjs             # Chromium; scratch in $TMPDIR/mega-ranger-checks/ranger-transport
RANGER_TRANSPORT_FIREFOX=${TMPDIR:-/tmp}/mega-ranger-spike/pw/firefox-1572/firefox/firefox node checks/ranger/transport.mjs
```

## The pane, with the real binary

`checks/ranger/pane.mjs` checks stage 3 of the card, a project's Ranger in mega's own page, against the real `ranger`, built as the transport check builds it or named in `RANGER_BIN`, with a second build for Restart in `RANGER_BIN_B`. [`checks/README.md`](../../checks/README.md) says what it covers. It takes a Firefox installed as above through `RANGER_PANE_FIREFOX`:

```sh
RANGER_BIN=<ranger> RANGER_BIN_B=<another build> node checks/ranger/pane.mjs
RANGER_PANE_FIREFOX=${TMPDIR:-/tmp}/mega-ranger-spike/pw/firefox-1572/firefox/firefox RANGER_BIN=<ranger> node checks/ranger/pane.mjs
```

## Changing the trial

Apply a patch to a clone at its revision, change it, and write the patch back:

```sh
patch=$PWD/probes/ranger/ranger-embed.patch    # from the mega checkout's root
git clone -q ../ranger /tmp/r && git -C /tmp/r checkout -q 5675cf5 && git -C /tmp/r apply "$patch"
# ... edit, then
git -C /tmp/r add -A -N && git -C /tmp/r diff 5675cf5 > "$patch"
```

`ranger-build-b.patch` applies on top of `ranger-embed.patch`, so regenerate it from a second commit on the clone.

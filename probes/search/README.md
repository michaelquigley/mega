# Search in LibreWolf

The `search` suite runs in Chromium. This runs the parts of Search that rest on the browser in LibreWolf itself, for stage 1 of `projects-that-come-and-go`: the text and scope kept with a history entry, Back and Forward across two entries at one address, focus, the draft through a result outside the workspace, and the shortcut.

`gecko.mjs` drives the browser headless through geckodriver, on a scratch profile, against a scratch mega and the committed fakes. Run it from the repository's root after `make checks` has built the binary:

```sh
MEGA_CHECKS_DIR=/var/tmp/mega-checks MEGA_CHECK_BIN=/var/tmp/mega-checks/mega \
  MEGA_CHECK_GECKODRIVER=/snap/firefox/current/usr/lib/firefox/geckodriver \
  MEGA_CHECK_GECKO_BINARY=/usr/bin/librewolf node probes/search/gecko.mjs
```

Name the geckodriver inside the snap. The wrapper in `/snap/bin` never says where it listens.

## 2026-12-29, LibreWolf 162.0.1

- **Search itself works,** opened by its button, with LibreWolf's settings as it ships them: all twelve steps, and the same twelve by the key with `privacy.resistFingerprinting` off.
- **Ctrl+Shift+Space does not reach the page as itself.** LibreWolf ships with fingerprinting resistance on, which hides Shift on the space. The page is told Ctrl+Space, mega's key for the reply box. Shift's own keydown never arrives either, so a page cannot tell the two apart.
- **Other keys keep their Shift there.** Ctrl+Shift with F, K, `/`, `.`, `\` and Backspace each arrived with it.
- **Not covered:** Michael's own profile, which may have the setting changed, and which keys his desktop or the browser's own commands take first. A driven key skips the desktop.

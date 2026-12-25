---
title: dfw window mode
state: pending
created: 2026-11-20
tags: [feature]
---

Give mega a window of its own so it can sit alongside other applications in the desktop's window switcher.

## Try dfx2

Michael still wants this mode and suggested `dfx2` on 2026-12-19. Its webview guide (`docs/current/webview.md` in dfx2 at `fd7d427`) describes an accepted webview on Linux/amd64 with WebKitGTK 4.1 and Windows/amd64 with WebView2.

Try `webview.Attach` against a disposable, already running mega. The window owns the browser and closing it leaves the service running. Check the live WebSocket stream, keyboard shortcuts, clipboard and links that would normally open another tab. Try a central sign-in separately if that is a use for the window.

The framework has been tried on both platforms. Mega in it still needs a trial. [Running the environment service on Windows](../mega-on-macos-and-windows/index.md) is independent.

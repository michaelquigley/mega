---
title: the release dialog shows stale background jobs as running
state: inbox
created: 2026-12-09
tags: [defect]
---

The Release dialog's job summary in `ui/src/components/InputPanel.tsx` says “2 background jobs are running”. If the operator has the dialog open when the page loses the service and a job finishes during the disconnect, the dialog still presents the cached count and list as current.

Use the dialog's existing `stale` flag to prefix the job summary with “Last known:” while the page is stale. Check it with the dialog open across a disconnect and reconnect. Once the page catches up, the warning should reflect the remaining jobs and disappear if they have all finished.

Terminus raised this under `honest-runtime-state` on pass `c4752309e6aa`. The badge and round-trip batch did not change `InputPanel.tsx`. Michael ruled on 2026-12-09 to capture it as a separate inbox defect.

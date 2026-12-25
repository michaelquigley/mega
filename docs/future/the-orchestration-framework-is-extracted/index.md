---
title: the orchestration framework is extracted
state: horizon
created: 2026-11-18
tags: [epic, spike]
---

Consider extracting the harness orchestration shared by mega, Mercurius and Terminus into a framework those tools and new projects can use. The longer aim is to run harnesses over the overlay.

## Start with a second consumer

Try one reviewer's actual run against mega's [harness interface](../../../internal/harness/harness.go). Which parts belong together? Translating the protocol is one possibility. Sharing the runtime's lifecycle, requests and log as well would commit the other tools to more of mega's model. The brokers need restartable, observable reviews whichever way the boundary falls.

Keep exact session identity, native permissions, a request never answered on the operator's behalf, honest reporting of what stopped, and the [versioned evidence](../../research/harness-capabilities.md). Account for [how mega ships the Claude bridge](../../current/mega.md#setting-up-claude). The binary carries the script and lockfile, and the operator installs the dependencies while mega is stopped.

## What is really shared

The November proposal for a common kit under the adapters found less duplication than expected. Looking for surviving processes was already shared. Verifying the session was mostly Claude's problem. The remaining repetition was refusing new work once a stop begins and ordering an answer against the harness settling its own request.

Try sharing those decisions while each adapter supplies the evidence its protocol gives it. Keep adapter tests unchanged. Check an answer arriving after a pi dialog's deadline but before the timer runs. A Codex settlement still on the pipe is an accepted uncertainty. Michael declined a fourth outcome for it on 2026-11-19. The release race already has its own refusal, `harness.ErrStopping`.

[Central](../../current/mega.md#central) shipped over direct QUIC with the existing service. [zrok](../connect-an-environment-to-central-over-zrok/index.md) covers a missing route. [Disposable environments](../sandboxed-ephemeral-environments/index.md) still name extraction as a dependency.

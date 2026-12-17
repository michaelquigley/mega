---
title: connect an environment to central over zrok
state: horizon
created: 2026-12-16
tags: [feature]
---

Offer zrok as a way to connect an environment to the [central application](central-application.md) when the environment cannot reach central directly. Keep the same projects, conversations and attention in the operator's browser.

## why

Michael's first two workstations can reach `apps.hq` directly. A development machine elsewhere on the internet might have no route to it. The operator should be able to bring that machine into the same interface without making a private service public.

## when we need it

Michael's [LLM gateway](https://github.com/openziti/llm-gateway) uses zrok internally to reach inference endpoints. One possibility discussed for mega was a closed private share on each remote environment, with central dialing it through the [Go SDK](https://pkg.go.dev/github.com/openziti/zrok/v2/sdk/golang/sdk). Leave the direction of the overlay connection open until we know which networks it needs to join.

Keep enrollment and revocation per environment. A [closed share](https://github.com/openziti/zrok/blob/main/website/docs/how-tos/shares/configure-permission-modes.md) grants access at the account level, and several machines may belong to one account. Settle how each end recognizes the enrolled peer before allowing commands.

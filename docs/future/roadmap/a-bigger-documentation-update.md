---
title: a bigger documentation update
state: horizon
created: 2026-12-09
tags: [documentation]
---

Go over mega's documents as a whole, and take up what the cleanup of `docs/future/` on 2026-12-09 left for later.

## what Michael said

On 2026-12-09, stopping the review of the new design document after six `clean` passes: "let's stop here. we'll probably be doing a bigger documentation update in the future, and we'll revisit then. for now, having `docs/future/` cleaned up is a good step in the right direction."

## background

Captured by the planning agent. The journal of 2026-12-09 has the whole record.

- **`docs/current/design.md` is new and not settled.** It is the built part of the old spec, cut back to its reasons and promises. Six terminus passes were `clean`, and each brought two to four advisory findings on a different sentence, none raised twice. What draws them is its absolute sentences, each tested against a corner of the code. The last four fixes were made after the last pass.
- **Its promise "permissions are never weakened" was pointed at and left.** The known gap in it is the card `mega-stops-mirroring-claudes-settings`.
- **Two qualities in the canon still say "the spec",** which no longer exists: `honest-runtime-state` has "all of which the spec defers", and `protocol-confined-to-adapters` has "the model/transport seam from the spec's census". Both mean the design now. The canon is Michael's to change.
- **The guide is about 50,000 words.** Whether the design and the guide divide their work well, claims and reasons in one and mechanism in the other, is a question for this read.
- **Dated notes on cards still say "the spec" in the past tense.** They were left as history.
- **Two records moved to `docs/research/` and were not removed:** the inventory of the simpler core, and the canon read against the design.

---
title: plan limits across accounts and environments
state: horizon
created: 2026-12-19
tags: [feature]
---

When fortyfive and twentytwo use the same plan, Michael wants to see that plan once on central. Today he looks under each machine in Environments.

Consider support for multiple accounts when designing this view. How can mega tell which account each environment used for a report, and which limits the accounts share? What happens to the last report when someone changes accounts on one machine?

Try the case where fortyfive reports 40% used and twentytwo later reports 50% for the same window on the same plan. Show 50% once, with its source and time. Adding the two would count the first 40% twice. Keep reports separate when mega cannot establish that they describe the same limit.

The [pace display](https://github.com/michaelquigley/mega/blob/d8e1a5507fd90458768773b37628d03e636bbb18/docs/future/roadmap/plan-limits-pace.md) can use the existing panels while these questions are open.

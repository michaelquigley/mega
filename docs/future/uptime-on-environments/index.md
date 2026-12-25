---
title: Uptime on Environments
state: evaluating
since: 2026-12-25
created: 2026-12-24
tags: [enhancement]
---

How long has each component been running? After a shutdown from central, systemd brought mega back on the same build. The version alone can't tell Michael whether the service restarted or the link just reconnected.

Show how long central, each environment's mega and each running Ranger have been up. For each environment, also show how long its current link to central has been connected. Leave host uptime out.

Try showing central's uptime once above the [grid](../../current/mega.md#the-environments-pages), each mega's beside the machine name, the link's beside its traffic and Ranger's beside its build on the machine page.

If the link drops and reconnects while all three processes keep running, only the link starts counting again. Restarting Ranger resets only Ranger's uptime.

Leave the machine page open through a restart. If the version arrived while Ranger was still idle, the page should pick up the running Ranger once the machine reports it.

The [design](design.md) follows a restart on the same build. The [plan](plan.md) takes all four readings through one stage.

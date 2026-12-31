---
title: tool foundation
state: building
since: 2026-12-29
created: 2026-12-29
tags:
  - epic
  - spike
---

we're getting ready to start growing additional tools. we should take what we learned from the ranger tool integration and consider generalizing it into an approach that will work as we grow more tools. we'll continue bringing feedback from additional tool designs into the model.

the ranger tool is currently _project-scoped_. we may want tools that are _globally-scoped_, providing new ui affordances at either the instance or site (central) level.

the upcoming `zrok-tool` item probably wants a project-scoped view as well as a globally-scoped view. i'd like to be able to see all of the zrok items across the instance, globally, and i would also like to have a surface that shows me just what's active for the project.

let's discuss what this might look like.

ideally our tool approach should result in systems that are shaped like ranger... they work in standalone modes without mega, but also integrate into mega seamlessly.

## Direction from the sketches

The [design draft](design.md) follows a note from an agent's command line to the operator's browser. The [plan](plan.md) starts by checking what a command can do under each harness's ordinary permissions, then uses a scratchpad to try a first version of the tool protocol.

Leave a reply half written, open zrok to check the preview the agent just shared, then return to the same passage and finish the reply. Every tool for the current project should be one click away. The [project menu](../../../work/mega-tool-views.html) gave that convenience to Ranger alone.

Use **Quiet** in the [tool strip sketch](../../../work/mega-tool-strip.html). A shallow header stays above the main pane as the conversation scrolls and as the operator moves between views. The project and machine are on the left. The conversation and tool glyphs stay in place on the right, with a short line under the current one.

Open another project's ring on the folded rail. The same glyphs run along the bottom of its pop-out, in the same order. Pick Ranger there to go straight to that project's board without opening a conversation or unfolding the panel.

To find a preview when you've forgotten which project it came from, open **Tools** in the footer of the panel or rail, beside Search. The palette lists tools that offer an environment view, each by name and its familiar glyph. In standalone mega, pick zrok. In Central, pick an environment listed under zrok. Either way you see all the shares and accesses on that machine.

## What a tool brings

A tool works on its own, supplies a view mega can embed and gives agents a way to operate it. When enabled in mega, it follows [Ranger's example](../../research/hosting-a-project-tool.md). The instance starts and manages it.

**A new tool can ship without a mega release.** Build it in its own repository, install its executable on one machine and name it in that machine's `mega.yaml`. At startup the tool tells mega its name, glyph, build, which views it offers and how to reach them. The same mega and Central binaries should be able to host a tool written after they shipped.

Start with two scopes, **project** and **environment**. Project views follow the tab's workspace. An environment view shows the whole machine, says so in its heading and leaves the navigator in the selected workspace. In both cases the owning environment supplies the interface and the API together. Two machines can run different versions of a tool. Central needs no tool installation.

Scope belongs to the view. We want one future [zrok broker](../zrok-tool/index.md) to manage the shares and accesses on an instance. The project view should show just the connections associated with that project. The environment view includes connections that belong to no project. A preview served from a temporary directory can still belong to the project that asked for it.

Use [launch context](design.md#the-agents-way-in) for automatic project association if the scratchpad can demonstrate it under each harness's ordinary permissions. Mega supplies its local URL and the project and conversation IDs. The tool decides how to use them.

## mega-sdk

Start `mega-sdk` with a working scratchpad and the written protocol. Describe how mega starts a tool, how the tool announces itself, how requests travel and how the interface mounts in the browser. Version those conventions so a tool author can implement them in any language without a checkout of mega. Let the example show which parts are worth extracting into optional Go or TypeScript libraries.

Give the [scratchpad](design.md#what-a-tool-author-supplies) both views. A small test page in the example exercises the mount. Try the rest with real mega and Central and two projects of the same name on different machines. Install the example on just one. Its glyph should appear on the right project, its environment view should be reachable from Central's palette, and a change should reach only the machine and project chosen. Add an operation to the tool and try it again with both mega binaries unchanged.

This gives us a way to try the conventions before moving Ranger over or settling the design of the zrok broker.

## First version

Limit [version 1](design.md#what-version-1-can-do) to the tool's own records for both the browser and the agent CLI. The project route gives the scratchpad the ID to store. Its interface looks up project names in mega's existing browser state. A project ID carries no permission to work in the checkout.

Mega keeps your place in the conversation and leaves the tool mounted while you switch views. Each tool owns its edits. If a Save loses its answer, mega reports the uncertainty and never resends it. The scratchpad keeps the text and tells you to check the notes before saving again. Leave [recovery after a restart](design.md#deferred-and-why) to the tool.

## Still open

Check [CLI access from each harness](design.md#what-would-establish-viability) and decide whether to keep the sketch's [right-click shortcut](../a-rows-own-menu-on-a-right-click/index.md).

## Deferred (and why)

Decide how to authorize file access and publishing when a tool needs them. The scratchpad needs neither. Keep Ranger on its existing integration. When we migrate Ranger to `mega-sdk`, decide how its process will discover projects and reach their checkouts. The zrok sketches show where to find connections once we design the broker's operations.

Wait for a tool that needs a site-wide view before deciding how Central would host one. The sketches tried a combined zrok view labelled Central. Choosing the environment in the palette fits the way the broker works and leaves each machine serving its own interface.

Environments is a good candidate for a global tool. Keep it where it is while independent tools teach us what they need from mega. Let that model settle before reshaping any of mega's own features as tools. In time, mega might be a harness orchestrator that hosts tools.

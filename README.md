# mega

mega brings Claude Code, Codex and pi into one browser tab. You talk to each agent directly. It runs in your checkout with your usual login, settings and permissions.

You can close the tab while the agents work. When you come back, your conversations are grouped by project and **Needs you** puts questions and approvals ahead of unread replies.

![A conversation with Claude Code about catching the start of a bird call. Six project rings run down the left side of the workspace.](docs/images/workspace.png)

Each ring on the left is a project. In this example, agents are working on five of the six. The pink **4** counts two pending approvals and two unread replies.

Here’s the same feature on the project’s [Ranger](https://github.com/michaelquigley/ranger) roadmap. You can edit the Markdown right in mega. If you stop halfway through to answer an agent, the edit and your place in it are still there when you get back.

![The same pre-roll feature open in Ranger, with the field test still to do. The expanded sidebar shows the four conversations that need attention.](docs/images/ranger-item.png)

## Central

If you work on several machines, [mega central](docs/current/mega.md#installing-central) gives you one workspace and one **Needs you** list across all of them. The agents and checkouts stay on their own machines.

## Getting started

[Download mega for Linux amd64](https://github.com/michaelquigley/mega/releases/latest) or [build from source](docs/current/getting-started.md#build-from-source). Put the binary on your `PATH`. You’ll need at least one agent [set up in your terminal](docs/current/getting-started.md#set-up-an-agent).

```sh
mega setup claude    # only for Claude Code, with Node 24 and npm
mega
```

Open <http://127.0.0.1:6342>, register a project and start a conversation or pick up a session from your terminal. The local page has no login. Keep it private.

[Installation and updates](docs/current/getting-started.md) · [How mega works](docs/current/design.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

The Claude Code, Codex and pi marks belong to their owners. Their use here implies no endorsement.

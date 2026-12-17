# Reading a host's record of a failure

Two read-only scripts for finding out why a turn or a runtime failed on a host, from mega's event logs and the system journal. They need only Python 3 on that host. Run them from a checkout anywhere:

```sh
ssh HOST 'python3 -I -' < probes/host-record/collect.py > /tmp/host-record/collect.txt
ssh HOST 'python3 -I - 2026-12-17T16:15:00Z 2026-12-17T16:18:30Z' < probes/host-record/window.py > /tmp/host-record/window.txt
```

- **`collect.py [DATA]`** prints memory and swap, harness versions, kernel and `systemd-oomd` kills, the Claude shim's lines in mega's log file, every failed turn and runtime error with the harness's reason, and any command mentioning a force-kill in the two minutes before a SIGKILL.
- **`window.py SINCE UNTIL [DATA]`** prints the system journal and every conversation's tool calls between two times, commands up to 6,000 characters.

`DATA` is mega's data directory, `~/.local/share/mega` by default. The output holds excerpts of private conversations: keep it in scratch, and delete it when done.

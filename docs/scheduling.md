# Scheduling the daily run

Open Sonar can prepare the day's follow-up batch by itself. A task in your operating system calls the agent in headless mode once a day, the agent runs the `sonar` skill, and the batch is waiting for your review when you sit down.

**A scheduled run never sends anything.** It only generates the batch. Sending requires an explicit human confirmation in `sonar-send`.

## Install

```bash
npm run sonar -- schedule install                       # every day at 09:00, agent from config
npm run sonar -- schedule install --time 18:30          # another time (HH:MM, 24h)
npm run sonar -- schedule install --agent codex         # force the agent (claude or codex)
npm run sonar -- schedule status
npm run sonar -- schedule remove
```

The agent defaults to the `agent` key in `workspace/config.json` (see `sonar-setup`). The `other` agent has no headless mode here, so pass `--agent claude` or `--agent codex`.

Installing again replaces the previous task. That is also how you change the time.

## What runs

The installer writes a wrapper script, `workspace/schedule/run.sh` (macOS and Linux) or `workspace/schedule/run.cmd` (Windows). It:

1. goes to the repository folder;
2. sets `SONAR_SCHEDULED=1`;
3. runs `npm run sonar -- cadence recompute --all`, which updates every lead's `next_followup_at`;
4. calls the agent with a fixed prompt: _"Run the sonar skill to prepare today's follow-up batch for approval. Do not send any message. Finish with a short summary."_

Claude runs as `claude -p "<prompt>" --allowedTools ...` with only the tools the cycle needs (the `npm run sonar` CLI, file read and write, web search and fetch). Codex runs as `codex exec --sandbox workspace-write "<prompt>"`.

Every line of output is appended to `workspace/logs/schedule-YYYY-MM-DD.log`.

## Per operating system

| System  | Mechanism            | Created by `install`                                           | Removed by `remove`         |
| ------- | -------------------- | -------------------------------------------------------------- | --------------------------- |
| Windows | Task Scheduler       | `schtasks /Create /SC DAILY /TN "OpenSonar" /TR <run.cmd> ...` | `schtasks /Delete /TN ...`  |
| macOS   | launchd              | `~/Library/LaunchAgents/com.opensonar.daily.plist`, loaded     | `launchctl unload -w`, file |
| Linux   | cron (user crontab)  | one line `M H * * * /bin/sh <run.sh> # open-sonar`             | that line only              |

On Linux the installer reads `crontab -l`, replaces any line containing `# open-sonar` and keeps every other line. The machine must be on (and, on Windows and macOS, you must be logged in) at the scheduled time. A missed run is not made up later; run `/sonar` by hand.

## The cadence

By default a lead is followed up at D+2, D+5 and D+12 after each message sent, then every 30 days. Change it in `workspace/config.json`:

```json
{ "cadence": { "steps": [2, 5, 12], "thenEveryDays": 30 } }
```

- `npm run sonar -- cadence show` prints the effective cadence.
- `npm run sonar -- cadence recompute --all` (or `<slug>`) recomputes `next_followup_at` from each lead's history.
- `npm run sonar -- cadence set <slug> 2026-03-01` sets a date by hand; `none` clears it.

Leads that opted out are never scheduled. When a lead replies after your last message the cadence pauses, because a person is now in the conversation; set a new date with `cadence set` when you want it to resume (a date set after the reply survives the daily recompute).

## Guarantee: no automatic sending

- The prompt the agent receives tells it not to send, and the `sonar` skill never sends.
- `SONAR_SCHEDULED=1` marks the run as unattended. Skills must treat it as "prepare only".
- Sending lives in `sonar-send`, which always asks for explicit human confirmation of the approved batch. A scheduled run has no human to confirm, so it stops at the batch.

## Logs and troubleshooting

- Read `workspace/logs/schedule-YYYY-MM-DD.log`.
- Run the wrapper by hand to reproduce: `sh workspace/schedule/run.sh` (or `workspace\schedule\run.cmd`).
- `npm run sonar -- schedule status` tells you whether the task is registered.

---
name: sonar
description: Orchestrates the full Open Sonar follow-up cycle (find due leads, research each, draft follow-ups, build a batch for human review). Use when the user says "rodar o sonar", "run sonar", "gerar follow-ups", "generate follow-ups", or "/sonar".
---

# sonar

Orchestrator for one follow-up cycle. It never sends anything: it produces a batch of drafts that a human reviews and approves.

Talk to the user in the user's language. These instructions are in English for you.

## Rules

- Nothing is sent in this skill. Sending belongs to `sonar-send` and requires explicit human approval.
- All data stays in `workspace/` (gitignored). Never upload or commit it.
- Use the CLI (`npm run sonar -- <cmd>`) for deterministic steps; do not reproduce them by reasoning.
- Skip leads that opted out.
- If the environment variable `SONAR_SCHEDULED=1` is set, this is an unattended scheduled run: only prepare the batch, never send, and do not wait for answers.

## Cycle

1. **Recompute the cadence.** Run `npm run sonar -- cadence recompute --all` so every lead has an up-to-date `next_followup_at` (D+2, D+5, D+12, then monthly by default; leads that replied or opted out are paused).
2. **Load config.** Read `workspace/config.json`. If it is missing, run the `sonar-setup` skill. _Depends on `sonar-setup` (#7), not yet available:_ tell the user setup is not implemented yet and stop.
3. **Find due leads.** Ask the CLI for the leads due today. _Depends on the lead and scheduling commands of `sonar-ingest` (#5), not yet available:_ tell the user leads cannot be listed yet and stop.
4. **For each due lead**, in order:
   1. Run `sonar-research` to gather fresh context about the lead. _Depends on #8, not yet available:_ continue using only the history already in the workspace and say so in the batch.
   2. Run `sonar-followup` to write the message, grounded in the company DNA and the research. _Depends on #9, not yet available:_ stop and tell the user drafting is not implemented yet.
5. **Write the batch** to `workspace/batches/batch_followups_YYYY-MM-DD.md` (today's date), one section per lead with the draft, the reasoning, and the sources.
6. **Open the review UI** at `open-sonar.localhost/lote/<YYYY-MM-DD>` so the human can review the batch. If the UI is not running, start it with `npm run dev` first.
7. **Summarize in chat**: how many leads were processed, how many drafts are ready, which were skipped and why, and the batch path and URL. State clearly that nothing has been sent.

## Meanwhile (until the dependencies ship)

Only this skill exists today. Say which step you reached, list the missing skills by issue number, and offer to help with what is available.

## Scheduling

To run this cycle every day without opening the agent, install the OS task with `npm run sonar -- schedule install [--time 09:00] [--agent claude|codex]`. The scheduled run only generates the batch; sending still needs an explicit human approval. Remove it with `npm run sonar -- schedule remove`. See `docs/scheduling.md`.

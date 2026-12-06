---
name: sonar
description: Orchestrates the full Open Sonar follow-up cycle (find due leads, research each, draft follow-ups, build a batch for human review). Use when the user says "rodar o sonar", "run sonar", "gerar follow-ups", "generate follow-ups", or "/sonar".
---

# sonar

Orchestrator for one follow-up cycle. It never sends anything: it produces a batch of drafts that a human reviews and approves.

Talk to the user in the user's language. These instructions are in English for you.

## Rules

- Nothing is sent in this skill. Sending belongs to `sonar-send` and requires explicit human approval of each message.
- All data stays in `workspace/` (gitignored). Never upload or commit it.
- Use the CLI (`npm run sonar -- <cmd>`) for deterministic steps; do not reproduce them by reasoning.
- Skip leads that opted out (the CLI already excludes them from `state due`).
- Scheduled run: if the environment variable `SONAR_SCHEDULED=1` is set, nobody is watching. Never ask questions, never send, never start servers. Build the batch and print the summary, nothing else.

## Cycle

0. **Setup check.** If `workspace/config.json` does not exist, follow `skills/sonar-setup/SKILL.md` first (in a scheduled run, stop and say setup is missing).
1. **Recompute the cadence.** Run `npm run sonar -- cadence recompute --all` so every lead has an up-to-date `next_followup_at` (D+2, D+5, D+12, then monthly by default; leads that replied or opted out are paused). On error, mention it in the summary and go on.
2. **Find due leads.** Run `npm run sonar -- state due --json`.
   - Zero due: tell the user clearly that no follow-up is due today. Then run `npm run sonar -- state list --json` and list the next upcoming `next_followup_at` dates (earliest first, up to 5) if there are any. Stop here: no batch, no review page.
3. **Draft for each due lead.** Process at most ~10 leads per run, oldest `next_followup_at` first, unless the user asks for more; say how many were left for the next run. For each lead, in order:
   1. Follow `skills/sonar-research/SKILL.md` for the lead.
   2. Follow `skills/sonar-followup/SKILL.md` for the lead with `--batch` set to today's date (`YYYY-MM-DD`, local time). Use the same date for every lead of this run.
   3. If a lead fails (research error, draft rejected twice, opted out), note it with the reason, skip it, and continue with the next one.
4. **Build the batch.** Run `npm run sonar -- batch build --json`. It regenerates `workspace/batches/batch_followups_<date>.md` from the history and prints the batch as JSON.
5. **Open the review page** (skip in a scheduled run).
   - If the web UI is running, open `http://open-sonar.localhost/lote/<date>`.
   - If it is not running, offer to start it with `npm run dev`, or point to the Markdown file `workspace/batches/batch_followups_<date>.md`.
6. **Summarize in chat.**
   - One line per lead: name, SPIN stage, the first line of the message, and the source domain (or "no external source").
   - Totals: processed, drafts ready, skipped (with reasons), leads left for the next run.
   - Paths and URL of the batch and the review page.
   - State clearly that **nothing was sent**, and how to approve: on the review page, or `npm run sonar -- batch decide <slug> --approve|--reject`. Sending is a separate step (`sonar-send`) that only runs after approval.

## Scheduling

To run this cycle every day without opening the agent, install the OS task with `npm run sonar -- schedule install [--time 09:00] [--agent claude|codex]`. The scheduled run only generates the batch; sending still needs an explicit human approval. Remove it with `npm run sonar -- schedule remove`. See `docs/scheduling.md`.

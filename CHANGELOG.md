# Changelog

All notable changes to Open Sonar are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-05

First public version.

### Added

- Project base: Next.js app with portless, core split into four layers (ingestion, context, intelligence, action), the `sonar` CLI and CI ([#20](https://github.com/leonipadua/open-sonar/pull/20)).
- Multi-agent skills in `skills/`, linked to Claude Code and Codex with `link-skills`, plus `AGENTS.md` ([#22](https://github.com/leonipadua/open-sonar/pull/22)).
- File-based lead state: profiles, append-only `history.jsonl` and dedup, so a lead never gets the same news twice ([#24](https://github.com/leonipadua/open-sonar/pull/24)).
- `company_dna.md` format, four niche templates and the `sonar-dna` skill ([#25](https://github.com/leonipadua/open-sonar/pull/25)).
- Normalization of any input file to Markdown and the `sonar-ingest` skill ([#26](https://github.com/leonipadua/open-sonar/pull/26)).
- `sonar-research`: the agent's own web search or Tavily, without repeating what was already sent ([#27](https://github.com/leonipadua/open-sonar/pull/27)).
- `sonar-setup`: interactive install, workspace config and `doctor` ([#28](https://github.com/leonipadua/open-sonar/pull/28)).
- `sonar-followup`: picks the SPIN stage and drafts each message with its source and rationale ([#29](https://github.com/leonipadua/open-sonar/pull/29)).
- `sonar-send`: sends approved messages through WhatsApp Web, with a daily limit, random pacing and typed confirmation ([#30](https://github.com/leonipadua/open-sonar/pull/30)).
- Daily batch file `batch_followups_YYYY-MM-DD.md` and the `sonar` orchestrator skill ([#31](https://github.com/leonipadua/open-sonar/pull/31)).
- Configurable cadence and `sonar schedule` for Task Scheduler, cron and launchd; scheduled runs never send ([#32](https://github.com/leonipadua/open-sonar/pull/32)).
- Web UI: Home, Leads (with file import) and DNA ([#33](https://github.com/leonipadua/open-sonar/pull/33)).
- Batch review in the UI: approve, edit, reject and export to PDF ([#34](https://github.com/leonipadua/open-sonar/pull/34)).
- "Generate follow-ups" button that runs `claude -p` or `codex exec` and streams the log live ([#35](https://github.com/leonipadua/open-sonar/pull/35)).
- Optional Coexistence mode (WhatsApp Cloud API) with the 24h window and re-engagement templates ([#36](https://github.com/leonipadua/open-sonar/pull/36)).
- Professional README in English and Portuguese, with screenshots, plus community files and issue/PR templates ([#21](https://github.com/leonipadua/open-sonar/pull/21), [#23](https://github.com/leonipadua/open-sonar/pull/23)).

### Fixed

- Dates without a time (next follow-up, publication date) showed one day early west of UTC ([#38](https://github.com/leonipadua/open-sonar/pull/38)).

[Unreleased]: https://github.com/leonipadua/open-sonar/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/leonipadua/open-sonar/releases/tag/v0.1.0

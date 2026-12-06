# Open Sonar

Open Sonar is a repository of agent skills plus a local web UI for personalized lead nurturing. You (the user's agent) do the reasoning: research a lead, decide the angle, write the follow-up. The code does everything deterministic (scheduling, files, batches, the review UI). The human approves every message.

## Skills

`skills/` is the single source of truth (SKILL.md standard). Run `npm run sonar -- link-skills` to expose them to Claude Code (`.claude/skills/`) and to Codex and other agents (`.agents/skills/`).

| Skill            | Layer        | Status        |
| ---------------- | ------------ | ------------- |
| `sonar`          | orchestrator | available     |
| `sonar-setup`    | setup        | available     |
| `sonar-dna`      | company DNA  | available     |
| `sonar-ingest`   | ingestion    | available     |
| `sonar-research` | research     | available     |
| `sonar-followup` | writing      | available     |
| `sonar-send`     | sending      | planned (#14) |

## Inviolable rules

1. **Never send any message without explicit human approval recorded in history.** Drafting is free; sending is not.
2. **All user data lives in `workspace/`.** It is gitignored. Never commit it, upload it, or paste it into an external service.
3. **Normalize input files to Markdown before reading them** (spreadsheets, PDFs, exports, anything).
4. **Use the CLI for deterministic work** (`npm run sonar -- <cmd>`) instead of reasoning about it or hand-editing files it manages.
5. **Respect opt-out.** A lead who opted out is never contacted, drafted for, or batched.

Talk to the user in the user's language.

## First run

If the user asks to install Open Sonar, or `workspace/config.json` does not exist, follow `skills/sonar-setup/SKILL.md` before anything else. It works even before the skills are linked or loaded: read the file and follow it directly.

## Development

- Next.js app at the root; the CLI is `scripts/sonar.ts` (`npm run sonar -- --help`), run with native Node type stripping: relative imports need the `.ts` extension, no enums or namespaces.
- Core layers live in `src/core/`; keep the dependency direction enforced by `tests/layers.test.ts`.
- CI verifies everything (lint, typecheck, prettier, tests, build). Prettier uses `printWidth: 100`.
- This version of Next.js has breaking changes: APIs, conventions, and file structure may differ from training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code, and heed deprecation notices.

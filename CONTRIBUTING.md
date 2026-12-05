# Contributing to Open Sonar

Thanks for taking the time to contribute! Open Sonar is a set of AI-agent skills for personalized lead nurturing, plus a local web UI. Every contribution helps, and this guide explains how to get started.

Please also read our [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- **Report bugs** using the bug report form.
- **Propose features** using the feature request form.
- **Write a new skill** in `skills/` (see [Writing a new skill](#writing-a-new-skill)). Use the new skill form to discuss it first.
- **Add a niche template** in `templates/` for a specific market or segment.
- **Improve the docs** in the README, this guide, or the code comments.
- **Translate** the docs into other languages.

For anything larger than a small fix, please open an issue first so we can agree on the approach before you spend time on it.

## Local setup

Requirements: Node.js 22.18 or newer (see `.nvmrc`).

```bash
git clone https://github.com/leonipadua/open-sonar.git
cd open-sonar
npm install
npm run dev
```

The dev server uses [portless](https://www.npmjs.com/package/portless) and is available at `http://open-sonar.localhost`.

## Checks

Run these before opening a pull request:

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript, no emit
npm test            # Vitest
npm run format      # Prettier (use format:check to verify without writing)
```

CI runs all of them on every pull request, so a red CI means one of these failed.

## Writing a new skill

Skills live in `skills/<name>/SKILL.md`. Each skill is a folder with a `SKILL.md` file that starts with frontmatter containing at least:

```markdown
---
name: my-skill
description: One sentence on what the skill does and when an agent should use it.
---
```

Guidelines:

- **Keep deterministic work in the CLI, not in the prompt.** Parsing, scoring, scheduling, and file handling belong in code under `src/core/` and `scripts/sonar.ts`. The skill should tell the agent which command to run and how to read its output.
- **Never send messages without human approval.** A skill may draft messages, but a person must approve each one before anything is sent.
- **Document the CLI commands the skill uses**, with the exact `npm run sonar -- <command>` invocations.
- **Keep the skill focused.** One skill, one job.

## Architecture: the layer rule

Core logic is split into four layers under `src/core/`. Dependencies go in one direction only:

- `ingestion` imports nothing from the other layers.
- `context` may import from `ingestion`.
- `intelligence` may import from `context`.
- `action` may import from all the layers above it.

A change that makes a lower layer import from a higher one will be asked to be reworked.

## Commit style

We use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` a new feature
- `fix:` a bug fix
- `docs:` documentation only
- `refactor:` code change that neither fixes a bug nor adds a feature
- `chore:` tooling, config, or maintenance

Example: `fix: handle empty company DNA file in context loader`

## Pull request flow

1. Open or pick an issue. Each pull request should address one issue.
2. Create a branch from `main`, for example `fix/15-short-description`.
3. Make your change, with tests where they apply, and run the checks above.
4. Open a pull request and include `Closes #<issue number>` in the description.
5. Say what you tested and what you did not test. Honest notes help reviewers.
6. Wait for CI to pass and for a maintainer review.

Please keep pull requests small. Large changes are easier to review when split into several focused pull requests.

## Ground rules

These rules are not negotiable:

- **Human in the loop.** Nothing is sent to a lead, a client, or any third party without a person approving it.
- **No features that auto-send or scrape private data.** Pull requests that add automatic sending, or that collect private personal data without a clear and explicit user action, will not be merged.
- **No real lead data.** Do not put real lead names, phone numbers, emails, or conversation logs in issues, pull requests, test fixtures, or screenshots. Use invented data.
- **User data stays local.** Everything under `workspace/` is gitignored and must never be committed.

Thank you for helping make Open Sonar better.

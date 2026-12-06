<p align="center">
  <strong>English</strong> · <a href="README.pt-BR.md">Português (Brasil)</a>
</p>

<p align="center">
  <img src="docs/assets/banner.svg" alt="Open Sonar: agent skills for personalized lead follow-up. Nothing is sent without your approval." width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <a href="https://github.com/leonipadua/open-sonar/actions/workflows/ci.yml"><img src="https://github.com/leonipadua/open-sonar/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.18-339933?logo=node.js&logoColor=white" alt="Node >= 22.18">
  <img src="https://img.shields.io/badge/works%20with-Claude%20Code-D97757" alt="Works with Claude Code">
  <img src="https://img.shields.io/badge/works%20with-Codex-412991" alt="Works with Codex">
  <a href="https://github.com/leonipadua/open-sonar/issues"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs welcome"></a>
</p>

> **Status: v0.1 is in development.** This README describes how Open Sonar works once v0.1 ships. Progress is tracked in the [v0.1 epic](https://github.com/leonipadua/open-sonar/issues/19).

## Install

Paste this into Claude Code or Codex:

```text
Install Open Sonar from https://github.com/leonipadua/open-sonar and guide me through the setup.
```

Your agent clones the repository, reads `AGENTS.md` and walks you through the setup one question at a time. Details in [Installation](#installation).

<!-- TODO(#18): demo GIF of the full cycle -->
> Demo GIF coming with v0.1 ([#18](https://github.com/leonipadua/open-sonar/issues/18)).

## Contents

- [What it is](#what-it-is)
- [How it works](#how-it-works)
- [Installation](#installation)
- [Using the web UI](#using-the-web-ui)
- [Using it from your agent](#using-it-from-your-agent)
- [Sending modes](#sending-modes)
- [Safety](#safety)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## What it is

Open Sonar is an open-source set of skills for AI coding agents (Claude Code and Codex) that runs personalized lead follow-up for agencies and businesses. Your own agent does the thinking: it researches each lead, picks the right SPIN stage and drafts a message grounded in a real source. The repository adds the parts that code handles without spending tokens (file conversion, lead state, deduplication, sending) and a local web UI for people who have a Claude or ChatGPT/Codex plan but never open a terminal. Every message goes into a batch that you review before anything is sent.

- **Runs on the agent you already use.** Your Claude or ChatGPT/Codex plan does the reasoning. There is no hosted backend.
- **Grounded follow-ups.** Each draft cites its source and explains why it fits that lead now.
- **No repeated news.** An append-only history per lead records what was already sent.
- **Human approval by default.** A draft never counts as sent until you approve it and it goes out.
- **Your data stays local.** Everything lives in `workspace/`, which is gitignored.

## How it works

### Architecture

Skills tell your agent what to do. The agent calls deterministic code in `src/core`, which reads and writes plain files in `workspace/`. The web UI uses the same core, so both paths see the same state.

```mermaid
flowchart LR
  user(["You"])
  agent["Your agent<br/>Claude Code or Codex"]
  ui["Web UI<br/>open-sonar.localhost"]

  subgraph skills["skills/"]
    orch["sonar<br/>orchestrator"]
    setup["sonar-setup"]
    dna["sonar-dna"]
    ingest["sonar-ingest"]
    research["sonar-research"]
    followup["sonar-followup"]
    send["sonar-send"]
  end

  subgraph core["src/core"]
    direction LR
    ing["ingestion"] --> ctx["context"] --> intel["intelligence"] --> act["action"]
  end

  ws[("workspace/<br/>DNA, leads, batches")]
  gate{"Human<br/>approval"}
  wa["WhatsApp Web<br/>or Coexistence"]

  user --> agent
  user --> ui
  ui -- "Generate follow-ups" --> agent
  agent -- runs --> skills
  skills --> core
  ui --> core
  core <--> ws
  act --> gate
  gate -- "approved only" --> wa
```

`src/core` has four layers with one-way dependencies: each layer may import only from the layers before it. A test (`tests/layers.test.ts`) enforces the rule.

| Layer | Responsibility |
| --- | --- |
| `ingestion` | Turn any file into Markdown and extract leads |
| `context` | Company DNA, lead state, cadence |
| `intelligence` | Types and contracts for research and drafting (the reasoning lives in the skills) |
| `action` | Batches, approval, sending |

### One follow-up cycle

```mermaid
sequenceDiagram
  autonumber
  participant S as Scheduler or you
  participant A as Agent running /sonar
  participant St as Lead state
  participant R as Research
  participant B as Batch and review page
  actor M as Manager
  participant W as sonar-send

  S->>A: start /sonar
  A->>St: which leads are due today?
  St-->>A: due leads and their history
  loop each due lead
    A->>R: native web search or Tavily
    R-->>A: findings
    A->>A: drop anything already sent to this lead
    A->>A: SPIN draft with source and rationale
  end
  A->>B: write batch_followups_YYYY-MM-DD.md
  B-->>M: review page opens at /lote/date
  Note over S,B: Scheduled runs stop here. They never send.
  M->>B: approve, edit or reject each message
  B->>W: approved messages only
  W->>St: append sent to history.jsonl
```

A few rules hold at every step:

- **Files are normalized first.** Any leads file (xlsx, csv, pdf, docx, txt, md) is converted to Markdown before the agent reads it. Spreadsheets are mapped by code; only free text goes to the AI.
- **The company DNA drives the writing.** `company_dna.md` holds your offer, promise, unique mechanism, social proof, objections, ideal customer profile, tone of voice and a SPIN matrix (Situation, Problem, Implication, Need-payoff). Templates ship for a marketing agency, a medical clinic, real estate and B2B SaaS.
- **State lives in files.** Each lead has `workspace/leads/<slug>/profile.md` and an append-only `history.jsonl` with these events: `researched`, `drafted`, `approved`, `rejected`, `sent`, `replied`, `opted_out`. Only `sent` counts as sent. This is how Open Sonar avoids repeating news and keeps the chronology of each conversation.
- **Older content is fair game.** A source does not need to be recent. It needs to be relevant and never sent to that lead before.

### Default cadence

```mermaid
timeline
  title Default follow-up cadence (configurable)
  D+0 : First contact
  D+2 : Follow-up 1
  D+5 : Follow-up 2
  D+12 : Follow-up 3
  Monthly : One follow-up per month
```

This is a default, not a rule. You set your own cadence during setup and can change it later.

## Installation

**Requirements**

- Node.js 22.18 or later
- Git
- Claude Code or Codex, with a Claude or ChatGPT plan

**Steps**

1. Paste the install prompt from the top of this page into your agent.
2. The agent clones the repository, reads `AGENTS.md` and runs the `sonar-setup` skill.
3. `sonar-setup` checks your Node version, installs dependencies and asks one thing at a time:
   1. About your business, which becomes `company_dna.md`
   2. An optional Tavily API key for research
   3. The sending mode (see [Sending modes](#sending-modes))
   4. The default cadence
   5. Your leads file
4. When setup finishes, the web UI opens at `open-sonar.localhost`.

**Manual setup (for developers)**

```bash
git clone https://github.com/leonipadua/open-sonar.git
cd open-sonar
npm install
npm run dev
```

`npm run dev` runs `portless run next dev`, so the app lives at `open-sonar.localhost` instead of a fixed port.

## Using the web UI

The web UI runs only on your machine. It has four screens:

| Screen | What you do there |
| --- | --- |
| **Home** | See who is due today, the next 7 days and the last batch |
| **Leads** | Upload a leads file and read each lead's timeline |
| **DNA** | Edit your company DNA |
| **Batch review** | Approve, edit or reject each drafted message |

The **Generate follow-ups** button runs your agent in headless mode (`claude -p "/sonar"` or `codex exec`) and streams the log live on the page.

Each run produces:

- `workspace/batches/batch_followups_YYYY-MM-DD.md`
- A review page at `open-sonar.localhost/lote/<date>`, which opens automatically
- A PDF export of the batch
- A short text summary back in the agent chat

<p align="center">
  <img src="docs/assets/screenshots/batch-review.png" alt="Batch review: approve, edit or reject each drafted message, with its source and SPIN rationale">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/home.png" alt="Home: follow-ups due today, the next 7 days and the last batch"><br><sub>Home</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/leads.png" alt="Leads: import a file and see every lead's stage and last event"><br><sub>Leads</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/lead.png" alt="Lead timeline: research, drafts, approvals, sends and replies"><br><sub>Lead timeline</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/dna.png" alt="Company DNA with the required-sections check"><br><sub>Company DNA</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/generate.png" alt="Generate follow-ups: runs your agent and streams its log live"><br><sub>Generate follow-ups</sub></td>
    <td width="50%"></td>
  </tr>
</table>

<sub>Screenshots use a fictional demo agency and leads.</sub>

## Using it from your agent

Everything the web UI does, your agent can do in chat. Run `/sonar` in Claude Code, or ask Codex for the `sonar` skill, and it runs the full cycle. You can also call one skill at a time:

| Skill | What it does |
| --- | --- |
| `sonar` | Orchestrates the full cycle: due leads, research, drafts, batch |
| `sonar-setup` | Interactive install and environment check |
| `sonar-dna` | Creates or updates `company_dna.md` from a niche template |
| `sonar-ingest` | Converts a leads file to Markdown and creates lead profiles |
| `sonar-research` | Finds relevant material per lead without repeating what was sent |
| `sonar-followup` | Picks the SPIN stage and drafts the message with source and rationale |
| `sonar-send` | Sends approved messages only and records `sent` |

Skills follow the `SKILL.md` standard. The canonical folder is `skills/`, linked into `.claude/skills` (Claude Code) and `.agents/skills` (Codex).

**Research.** By default the agent uses its native web search. If you set `TAVILY_API_KEY`, it uses [Tavily](https://tavily.com) instead.

**Scheduling.** Your operating system's scheduler (Task Scheduler on Windows, cron on Linux, launchd on macOS) calls the agent on your cadence. Scheduled runs only generate the batch. They never send.

**CLI.** The deterministic scripts are also available from the terminal:

```bash
npm run sonar -- --help
```

## Sending modes

You pick the sending mode during setup.

| Mode | How it works | Tokens per message | Agents | Notes |
| --- | --- | --- | --- | --- |
| **Playwright script** (suggested default) | A script drives WhatsApp Web | None | Claude Code and Codex | Predictable. Scan the QR code once. |
| **Claude in Chrome** | The agent drives your own browser | More | Claude only | Uses more tokens, since the agent operates the page for every message. |
| **Coexistence** (WhatsApp Cloud API) | Official API | None | Claude Code and Codex | Official but less common. Free-form text only inside the 24-hour window; approved templates outside it. |

## Safety

Open Sonar keeps a human in the loop by default. **Nothing is ever sent without approval.**

Anti-ban protections:

- A daily sending cap
- Random intervals between messages
- Confirmation before each batch
- Sending stops on the first error
- Opt-outs are respected: a lead who opts out is not contacted again

Your data stays on your machine. Leads, company DNA, batches and the WhatsApp session live in `workspace/`, which is gitignored.

## Project structure

```text
open-sonar/
├── skills/                 # planned: SKILL.md files, linked into .claude/skills and .agents/skills
├── templates/              # planned: company DNA templates by niche
├── src/
│   ├── app/                # Next.js web UI
│   └── core/
│       ├── ingestion/      # any file to Markdown, lead extraction
│       ├── context/        # company DNA, lead state, cadence
│       ├── intelligence/   # types and contracts for research and drafting
│       └── action/         # batches, approval, sending
├── scripts/
│   └── sonar.ts            # CLI: npm run sonar -- <command>
├── tests/
├── workspace/              # planned, gitignored: your data
│   ├── company_dna.md
│   ├── leads/<slug>/       # profile.md and history.jsonl
│   └── batches/            # batch_followups_YYYY-MM-DD.md
├── AGENTS.md               # planned: entry point for agents
└── .github/workflows/ci.yml
```

## Roadmap

v0.1 is tracked in the [v0.1 epic (#19)](https://github.com/leonipadua/open-sonar/issues/19). In short:

- **Done:** project base with Next.js, portless, the four core layers, the `sonar` CLI and CI ([#1](https://github.com/leonipadua/open-sonar/issues/1))
- **Foundations:** multi-agent skills folder and `AGENTS.md` ([#3](https://github.com/leonipadua/open-sonar/issues/3)), file-based lead state and dedup ([#4](https://github.com/leonipadua/open-sonar/issues/4)), file normalization ([#5](https://github.com/leonipadua/open-sonar/issues/5)), company DNA and niche templates ([#6](https://github.com/leonipadua/open-sonar/issues/6)), interactive setup ([#7](https://github.com/leonipadua/open-sonar/issues/7))
- **Intelligence:** research without repeats ([#8](https://github.com/leonipadua/open-sonar/issues/8)), SPIN drafts with source and rationale ([#9](https://github.com/leonipadua/open-sonar/issues/9))
- **Action:** batch file and orchestrator ([#10](https://github.com/leonipadua/open-sonar/issues/10)), WhatsApp Web sending ([#14](https://github.com/leonipadua/open-sonar/issues/14)), Coexistence ([#15](https://github.com/leonipadua/open-sonar/issues/15)), scheduled cadence ([#16](https://github.com/leonipadua/open-sonar/issues/16))
- **Web UI:** Home, Leads and DNA ([#11](https://github.com/leonipadua/open-sonar/issues/11)), batch review and PDF export ([#12](https://github.com/leonipadua/open-sonar/issues/12)), Generate follow-ups button ([#13](https://github.com/leonipadua/open-sonar/issues/13))
- **Release:** community files ([#17](https://github.com/leonipadua/open-sonar/issues/17)), demo GIF, screenshots, changelog and tag ([#18](https://github.com/leonipadua/open-sonar/issues/18))

**After v0.1:** `pyopen-sonar`, a Python version with low token cost that depends less on AI.

## Contributing

Contributions are welcome. A full `CONTRIBUTING.md` is coming in [#17](https://github.com/leonipadua/open-sonar/issues/17). Until then:

- Open an issue before a large change, so we can agree on the approach.
- Keep pull requests small and focused, with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
- CI runs lint, typecheck, Prettier, tests and the build on every pull request.

## License

[MIT](LICENSE) © Sabre and Open Sonar contributors

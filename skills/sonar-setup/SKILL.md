---
name: sonar-setup
description: Installs and configures Open Sonar interactively (clone, Node check, dependencies, company DNA, Tavily, sending mode, cadence, leads) and verifies the environment with doctor. Use when the user says "install open sonar", "instale o open sonar", "configurar o open sonar", "setup", or on first run when workspace/config.json does not exist.
---

# sonar-setup

Takes a non-technical user from zero to a working Open Sonar: installs it, asks about the business, saves the choices in `workspace/config.json` and opens the web UI. It can be re-run at any time and only asks what is still missing.

Talk to the user in the user's language. These instructions are in English for you.

## Rules

- Never send any message. Setup only configures.
- All user data stays in `workspace/` and `.env`. Never commit `.env`. Never upload the leads file anywhere.
- Audience is non-technical: plain words, **one question at a time**, wait for the answer. Before running any command, say in one sentence what it does and why. Never dump a list of commands.
- Never print an API key back to the user. Never run `portless trust` or anything needing admin rights without asking first.
- Run the CLI as `npm run sonar -- <command>` from the repository root.

## Flow

### 0. Install (when coming from the README prompt)

Skip this step if you are already inside the Open Sonar repository (a `skills/sonar-setup/SKILL.md` exists in the current folder or a parent). Otherwise:

1. Ask where to put it (default: the user's home folder). Run `git clone https://github.com/leonipadua/open-sonar` there and `cd open-sonar`. If `git` is missing, explain how to install it for the user's system and stop until it is done.
2. Check Node with `node -v`. Open Sonar needs **22.18 or later**. If it is missing or older, explain that Node is the engine that runs the tool, point to the LTS installer at https://nodejs.org (or the OS package manager), ask the user to open a new terminal afterwards, and **stop until it is done**.
3. Tell the user that `npm install` downloads what the project needs and can take a few minutes, then run it.
4. Run `npm run sonar -- link-skills`. This makes the `/sonar...` skills available to the agent.
5. Tell the user: in Claude Code, the `/sonar...` skills show up after restarting the session. Meanwhile, keep following this file directly.

### 1. Check what is already done

Run `npm run sonar -- doctor --json`. Read the `checks`:

- Any `fail`: explain it in plain words using its `hint`, fix it (or guide the user) and re-run.
- The `setup` check lists what is missing among `company_dna`, `sending.mode`, `leads`. Also read `npm run sonar -- config get` to see the current choices.

**Idempotent**: skip every step below whose result already exists (DNA complete, Tavily or native research already chosen, sending mode set, leads present). Tell the user what is already done and only ask what is missing. Cadence and Tavily have defaults, so on a re-run only offer them if the user wants to change something.

### 2. Company DNA

If `company_dna` is missing, follow `skills/sonar-dna/SKILL.md`. Explain first: "I need to learn about your business so every message sounds like you."

### 3. Tavily (optional)

Explain in one sentence: Tavily is a web search service that can make research on each lead sharper; without it, your agent uses its own web search, which already works. Ask if the user has a key and wants to use it.

- Yes: ask for the key. Write `TAVILY_API_KEY=<key>` into `.env` at the repository root (create it from `.env.example` if missing, replacing the empty line; keep the other lines). Do not echo the key back. Then run `npm run sonar -- config set research.provider tavily`.
- No: keep the default (`native`). Nothing to do.

### 4. Sending mode

Present the three options with their trade-offs, recommend the first one, and ask which to use:

| Mode | How it works | Pros and cons |
| --- | --- | --- |
| **Playwright script** (recommended) | A script drives WhatsApp Web | Predictable, no tokens spent per message, works with Claude Code and Codex. You scan a QR code once. |
| **Claude in Chrome** | Your agent drives your own browser | The agent operates the page for every message, so it uses more tokens. Claude only. |
| **Coexistence** (WhatsApp Cloud API) | Official Meta API | Official and no tokens per message, but needs a Meta setup. Free-form text only within 24 hours of the lead's last message; approved templates outside that window. |

Save with `npm run sonar -- config set sending.mode <playwright|claude-in-chrome|coexistence>`.

If the user picks **Coexistence**, guide them through `docs/coexistence.md`: they need `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_WABA_ID` in the `.env` file at the repo root (copy `.env.example`). Ask them to paste the values into `.env` themselves; never ask for the values in the chat and never echo or print them back. Because free text only works inside the 24-hour window, ask whether they already have an approved re-engagement template (one body variable `{{1}}` for the first name). If so: `npm run sonar -- config set coexistence.templateName "<template name>"` (and `coexistence.templateLanguage <code>` if it is not `pt_BR`). Without a template, leads outside the window are not sent.

Then mention the anti-ban limits: a daily limit (default 30 messages) and a random interval between messages (default 45 to 120 seconds). Offer to change them: `config set sending.dailyLimit <n>`, `config set sending.minIntervalSeconds <n>`, `config set sending.maxIntervalSeconds <n>`.

### 5. Default cadence

Show the defaults: follow up at D+2, D+5 and D+12 after the first contact, then every 30 days. Ask if they want to adjust. If so, save with `config set cadence.steps [2,5,12]` (use the new numbers) and `config set cadence.thenEveryDays 30`.

### 6. Leads file

If `leads` is missing, ask for the path of the leads file (spreadsheet, CSV, PDF...) or let the user drop or paste it in the chat. Follow `skills/sonar-ingest/SKILL.md`. The file stays on the user's machine; never upload it.

### 7. Finish

1. Detect the agent running you (Claude Code, Codex or other) and run `npm run sonar -- config set agent <claude|codex|other>`.
2. Run `npm run sonar -- config set setup.completedAt "<current ISO timestamp>"`.
3. Run `npm run sonar -- doctor` again and fix anything that is a `fail`.
4. Start the web UI: run `npm run dev` in the background and open the URL it prints. Normally that is `https://open-sonar.localhost`. If portless prints an `http://open-sonar.localhost:<port>` address instead (HTTPS on port 443 unavailable), use whatever it prints. If it asks for a certificate trust step or admin rights, explain and ask before doing anything.
5. Close with a short summary in plain words: what was configured (business, research, sending mode, cadence, number of leads) and the next step. Tell the user to say "rode o sonar" (or "run sonar") whenever they want the agent to generate the follow-ups for review.

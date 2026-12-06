---
name: sonar-send
description: Sends the approved, not yet sent follow-up messages through WhatsApp Web (Playwright script or Claude in Chrome) with a daily limit, random intervals, explicit confirmation and stop-at-first-error. Use when the user says "enviar aprovados", "send approved", "/sonar-send", or asks to send the approved batch.
---

# sonar-send

Sends the messages that a human already approved. The sending queue is built by code from each lead's `history.jsonl`: an `approved` event with no later `sent` event for the same text, for a lead with a phone who has not opted out. **Anything that is not in the queue is not approved and must never be sent.**

Talk to the user in the user's language. These instructions are in English for you.

## Rules

- Never send, type or paste any message that is not in the output of `npm run sonar -- send queue --json`. Never edit, shorten or "improve" an approved message.
- Never send without the user's explicit confirmation in this chat, given after you showed the exact list (lead, phone, message). A general "go ahead" earlier in the conversation does not count; ask again for each batch.
- Respect the limits: `dailyLimit` messages per day (`remainingToday` in the queue output), a random 45 to 120 second wait between messages (`minIntervalSeconds` and `maxIntervalSeconds`), and stop at the first error. Never retry a failed message automatically.
- Honor opt-outs. If a lead replies asking to stop, record it: `npm run sonar -- state append <slug> '{"type":"opted_out","at":"<ISO now>","reason":"<why>"}'`. That lead leaves the queue for good.
- Data stays in `workspace/`. Do not copy phones or messages anywhere else.

## Flow

1. **Read the mode.** `workspace/config.json`, key `sending.mode`: `playwright` (default when missing), `claude-in-chrome` or `coexistence`.
2. **Read the queue.** `npm run sonar -- send queue --json`. The output has `mode`, `dailyLimit`, `remainingToday`, `minIntervalSeconds`, `maxIntervalSeconds` and `items` (`slug`, `name`, `phone`, `batch`, `message`). In `coexistence` mode each item also has `window` (`open` or `closed`) and `willSend` (`text`, `template` or `blocked`).
   - If `items` is empty, say nothing approved is waiting and stop. Point to the web UI or `sonar-followup` to draft and approve.
   - If `remainingToday` is 0, say the daily limit is reached and stop.
3. **Show the plan.** List the first `min(items, remainingToday)` items: lead name, phone and a preview of the message. Say how many will go out and how long it will take (about one wait per message). Mention anything left for another day.
4. **Ask for explicit confirmation** in the chat ("Send these N messages now?"). Wait for a clear yes. If the user changes their mind about one lead, leave that lead out (use the Playwright `--limit` or skip it in the browser flow) or send nothing.
5. **Send**, according to the mode.

### Playwright mode (script)

- First time (no saved session): `npm run sonar -- send login`. Explain that a Chrome window opens, the user scans the QR code in WhatsApp > Linked devices once, and the session is kept in `workspace/.whatsapp-profile`. The command ends when the chat list appears. If the WhatsApp session expires later, run it again.
- Optional preview: `npm run sonar -- send run --dry-run`.
- After the user confirmed in step 4: `npm run sonar -- send run --yes` (add `--limit N` to send fewer). The window is visible during the run; ask the user not to close it.
- Report the summary: how many were sent, any failure (`send_failed` is recorded in that lead's history), how many remain. On failure explain what happened (invalid number, session expired, WhatsApp Web changed) and stop. Do not retry without the user asking.

### Coexistence mode (WhatsApp Cloud API, script)

Uses Meta's official API, so there is no browser and no QR code. Needs `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` in `.env` (see `docs/coexistence.md`). If they are missing, `send run` stops with a clear error; point the user to `sonar-setup` Step 4. Never print the token.

WhatsApp only allows free-form text within 24 hours of the lead's last message. For each item in step 3, tell the user which case applies (from `window` and `willSend`):

- `window: open` (`willSend: text`): the approved message goes out as written.
- `window: closed` and `willSend: template`: only the approved re-engagement template goes out (with the lead's first name). **The approved message text is not delivered.** The template re-opens the conversation; once the lead replies, the approved draft can be sent. Say this plainly.
- `window: closed` and `willSend: blocked`: no template is configured, so nothing is sent and the run records `send_failed` for that lead and stops. Offer `config set coexistence.templateName "<approved template>"`, or leaving that lead for later.

The confirmation rules are the same as in the other modes: show the exact list, ask in the chat, and only after a clear yes run `npm run sonar -- send run --yes` (optionally `--dry-run` first, or `--limit N`). Records are the same too: `sent` (channel `coexistence`) or `send_failed`, and the run stops at the first error. A template send is recorded as `sent` with the message `[template: <name>]`, not the approved text: the approved draft stays in the queue and goes out on a later run, once the lead replies and the window opens. The template goes out only once per approval; later runs skip that lead until it replies. Tell the user it was the template that was delivered.

### Claude in Chrome mode (the agent drives the user's browser)

Uses more tokens, since you operate the page for every message. Needs the user to be logged in to WhatsApp Web in that browser.

For each item, in queue order, up to `remainingToday`:

1. Open `https://web.whatsapp.com/send?phone=<digits>&text=<url-encoded message>` (digits only, no `+`, spaces or dashes).
2. Wait for the chat to load. If WhatsApp says the number is not valid, or the page needs a login, stop and report it.
3. Read the text in the message box and check that it matches the approved message exactly. If it differs in any way, do not send; stop and report.
4. Press Enter (or the send button) once and check that the message appears as sent in the chat.
5. Record it: `npm run sonar -- send mark-sent <slug> --channel claude-in-chrome --batch <batch>`.
6. Wait a random 45 to 120 seconds before the next one (not after the last).

On any error (page not loading, text mismatch, no confirmation that it was sent, unexpected dialog), stop the whole run. If you are not sure whether a message went out, ask the user to check the chat before recording anything, to avoid a duplicate.

## Safety

WhatsApp may restrict or ban numbers that send unsolicited or bulk messages, and automating WhatsApp Web is against its terms. The protections here reduce the risk but cannot remove it.

- Keep volumes low. The default cap is 30 messages per day; do not suggest raising it for a new or recently used number.
- Only contact leads who expect to hear from the user or have a real relationship or reason. Never message cold lists.
- Keep the messages personal and grounded in the cited source. Repeated identical text is a spam signal.
- Stop sending and tell the user if replies turn negative or the number gets warnings.
- Use a number the user can afford to lose, or the official Cloud API (coexistence mode).

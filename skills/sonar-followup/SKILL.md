---
name: sonar-followup
description: Writes a short, personalized WhatsApp follow-up draft for a lead, picking the SPIN stage from the history and grounding it in a researched source and the company DNA, with a rationale for the manager. Use when the user says "escrever follow-up para <lead>", "write a follow-up", or when sonar calls it after sonar-research.
---

# sonar-followup

Writes one draft per lead and records it as a `drafted` event with the SPIN stage, the source and a rationale. It never sends anything: the batch file and the human approval come later (#10, #12).

Talk to the user in the user's language. These instructions are in English for you. The draft itself is written in the lead's language (default pt-BR).

## Rules

- Nothing is sent here. Only `followup draft` writes to the history.
- Never state a fact that is not in the chosen source or in `workspace/company_dna.md`. No invented numbers, results, prices, dates or names.
- Make no promise beyond the DNA (Offer, Promise). Obey "Do Not Say" to the letter.
- A lead who opted out is skipped: no draft.
- No hard sell, no link shorteners, no emojis unless the DNA Tone of Voice allows them.
- Keep data inside `workspace/`.

## Flow (per lead)

1. **Read the context.**
   - `npm run sonar -- followup stage <slug> --json`: the suggested `stage`, the `reason`, `changeAngle` and `lastFindings` (findings researched after the last message sent, newest first).
   - `npm run sonar -- state show <slug> --json`: the profile and the timeline (previous messages and replies).
   - `workspace/company_dna.md`: Tone of Voice, SPIN Matrix, Do Not Say, Follow-up Angles, Offer, Promise.
2. **Pick the angle.**
   - Best fresh finding: the one that fits this lead now and the chosen stage (a SPIN Matrix trigger or a Follow-up Angle). If `changeAngle` is true, pick a finding or angle different from the previous messages.
   - If there is no usable finding, use a DNA-based angle with no external source. Then omit `--source-url` and say so in the rationale.
3. **Write the message** to a temp file such as `workspace/tmp/<slug>.txt`:
   - First-name greeting, then 2 to 4 short sentences, WhatsApp style (under 700 characters).
   - One concrete hook taken from the source.
   - One SPIN question for the chosen stage, taken or adapted from the DNA SPIN Matrix for that stage.
   - Include the source link only when it helps the lead; never a shortened link.
   - Tone from the DNA "Tone of Voice". No placeholders such as `{{nome}}` or `[nome]`.
4. **Write the rationale for the manager** in 1 to 3 sentences, in the user's language: the SPIN stage, why this finding fits this lead now, and the reaction we expect.
5. **Record the draft.**
   `npm run sonar -- followup draft <slug> --message-file workspace/tmp/<slug>.txt --spin-stage <situation|problem|implication|need-payoff> --rationale "<rationale>" [--source-url <url>] [--batch <YYYY-MM-DD>]`
6. **Handle the exit code.**
   - 0: recorded.
   - 3: that source was already sent to this lead. Pick another finding (or a DNA angle) and rewrite.
   - 5: the lead opted out. Skip this lead and tell the user.
   - 1: invalid draft (the problems are printed). Fix them and retry once; if it fails again, report the problems.
7. **Report** the draft, the stage, the source and the rationale, and state that nothing was sent.

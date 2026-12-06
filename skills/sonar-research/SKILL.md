---
name: sonar-research
description: Researches fresh, relevant news for a lead using native web search or Tavily, skipping anything already sent, and records the best findings in the lead's history. Use when the user says "pesquisar novidades para <lead>", "research this lead", or when sonar calls it for a due lead.
---

# sonar-research

Finds 1 to 3 real, relevant, unsent pieces of news or content for a lead and records them as `researched` events. `sonar-followup` (#9) turns them into drafts.

Talk to the user in the user's language. These instructions are in English for you.

## Rules

- Never contact the lead. This skill only reads the web and writes to the lead's `history.jsonl`.
- No data outside `workspace/`. Do not put lead data in queries beyond what is needed (company, industry, city); never send phone, email or notes to a search provider.
- Never invent details. Every finding needs the real source URL and a factual summary of what the source says.
- Skip anything already sent to this lead. Older content is valid when it is relevant and was never sent to this lead.

## Flow (per lead)

1. **Read the context.**
   - `workspace/company_dna.md`: use Follow-up Angles, the SPIN Matrix triggers and Do Not Say.
   - `npm run sonar -- state show <slug> --json`: the profile (company, role, city, notes), the current SPIN stage and the timeline (what was already researched and sent).
2. **Check the budget.** Read `research.maxSearchesPerLead` from `workspace/config.json` (default 3, `research.minRelevance` default 0.6). Count the `researched` events of this lead dated today; that is the heuristic for searches already used. Do not run more searches than remain.
3. **Build 2 to 4 targeted queries** from the lead's company, industry and city plus the DNA angles and the triggers of the lead's current SPIN stage. When the lead is Brazilian, write the queries in Brazilian Portuguese. Do not repeat a query that matches something already in the timeline.
4. **Search.**
   - Default: the agent's native web search.
   - If Tavily is configured (`TAVILY_API_KEY` set and `research.provider` is `tavily`): `npm run sonar -- research search "<query>" --max 5 --json`. If it exits 2, Tavily is not configured; use native search.
5. **Check each candidate before proposing it.** Run `npm run sonar -- research check <slug> --url <url>`. If `sent` is true, discard it. If `researched` is true, skip it too (it is already recorded).
6. **Score relevance from 0 to 1** against the lead's context and the DNA (does it fit an angle or a SPIN trigger, is it about the lead's company, sector or city, is it factual and useful for a legitimate reason to write). Discard anything below `minRelevance`. Do not discard a result only because it is old.
7. **Record the best 1 to 3.** For each:
   `npm run sonar -- research add <slug> --url <url> --title "<title>" --summary "<summary>" --relevance <0-1> [--published-at <date>]`
   Write the summary in the lead's language: short, factual, only what the source says. Use `--content-file` when you saved the article text, so the same article under another URL is detected. Exit code 0 means recorded, 3 means already sent, 4 means duplicate; on 3 or 4 move on to the next candidate.
8. **Report** a short list of the findings recorded for this lead (title, URL, relevance, one-line reason) for `sonar-followup`, or say that nothing relevant and unsent was found. Do not draft messages here.

If the budget is spent or the web search is unavailable, say so and finish with what is already in the history.

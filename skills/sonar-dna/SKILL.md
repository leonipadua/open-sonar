---
name: sonar-dna
description: Creates or updates the company DNA (workspace/company_dna.md), the document every follow-up is grounded in, from a niche template or a 5-question wizard. Use when the user says "configurar minha empresa", "company dna", "criar/atualizar o DNA da empresa", "set up my company", or when sonar-setup calls it.
---

# sonar-dna

Builds `workspace/company_dna.md`: offer, promise, mechanism, ICP, proof, objections, tone, SPIN matrix, forbidden claims and follow-up angles. The format and the meaning of each section are in `docs/company-dna.md`; read it before drafting.

Talk to the user in the user's language. Write the DNA in the user's language too. These instructions are in English for you.

## Rules

- Nothing is sent in this skill; it only writes the DNA file.
- User data lives only in `workspace/` (gitignored). Never write the DNA or any fact about the user's business anywhere else (not in `templates/`, `docs/`, `skills/` or the repo root).
- Never invent facts: names, numbers, cases, certifications, prices, testimonials. If something was not said by the user or found on the user's site, leave it out or mark it as inferred.
- The `## ` headings are canonical English keys (see `docs/company-dna.md`). Never translate, rename or remove them.
- Always show the result and get explicit approval before saving.

## Flow

### 1. Check for an existing DNA

If `workspace/company_dna.md` exists, do not start over. Tell the user it exists and offer to **update one section** (or, only if the user insists, rewrite everything). Go to "Incremental update".

If it does not exist, go to step 2.

### 2. Template or scratch

Ask which starting point the user prefers:

- Start from a niche template in `templates/`: `agencia-marketing.md` (marketing agency), `clinica-medica.md` (medical or dental clinic), `imobiliaria.md` (real estate), `b2b-saas.md` (B2B SaaS).
- Start from scratch.

With a template: read it, then use the wizard answers to replace every `{{placeholder}}` with real facts and to adapt offer, objections and angles to the user's business. Templates are written in Brazilian Portuguese; if the user speaks another language, translate the content (keep the headings in English). Remove any template statement that does not apply to the user.

### 3. Wizard: exactly 5 questions, one at a time

Ask one question, wait for the answer, then ask the next. Keep each question short and give a one-line example. Do not batch them.

1. What do you sell, and to whom?
2. What result do you promise, and in what timeframe?
3. What makes you different: how do you deliver that result?
4. What proof do you have: cases, numbers, testimonials, certifications?
5. What are the main reasons leads hesitate or do not buy?

After question 5, ask once for an **optional website URL**. If given, fetch and read it with the agent's web fetch tool and use it only to enrich: company description, offer, proof and tone found on the site. Facts from the site count as sourced; say so when you present the draft. If the fetch fails, say so and continue without it.

If an answer is vague ("quality service"), ask one follow-up for a concrete example before moving on, then continue. Do not add more questions.

### 4. Draft the full DNA

Write the entire document with every required `## ` heading, in this order: Company, Offer, Promise, Unique Mechanism, Ideal Customer (ICP), Social Proof, Objections, Tone of Voice, SPIN Matrix (with `### Situation`, `### Problem`, `### Implication`, `### Need-payoff`), Do Not Say, Follow-up Angles.

- Derive the SPIN matrix from the answers: for each stage, questions to ask plus triggers or news angles that fit it.
- Derive Follow-up Angles from the ICP and the business: what kinds of news or content give a legitimate reason to write.
- Derive Do Not Say from the promise and the sector: no guaranteed results, and any compliance limits that apply to the sector (health, finance, real estate and others have advertising rules). When unsure about a rule, say so instead of citing one.
- Anything not stated by the user or the site, but reasonably inferred, must be marked `(inferido — confirmar)` (or `(inferred — confirm)` in English).
- Anything unknown and not inferable stays as an explicit gap listed for the user, not a made-up value.

### 5. Show and get approval

Show the full draft in chat. List separately every `(inferido — confirmar)` item and every gap, and ask the user to confirm, correct or fill them. Apply edits and show the changed parts again. Save only after the user clearly approves.

### 6. Save and validate

Write `workspace/company_dna.md` (create `workspace/` if needed). Then validate completeness: check that every required `## ` heading in `docs/company-dna.md` appears in the file (case-insensitive), and that the four `###` SPIN subsections exist. A CLI validator may come later; for now do this check yourself. If a heading is missing, fix it and save again. Also confirm no `{{placeholder}}` is left; ask the user about each one that is.

Finish with a short summary: the path saved, how many inferred items remain unconfirmed, and that nothing was sent.

## Incremental update

Use when `workspace/company_dna.md` already exists.

1. Ask which section the user wants to change (list the 11 headings).
2. Show the current content of that section only and ask what should change. Ask only what is needed; do not rerun the full wizard.
3. Draft the new version of that section, following the same rules (no invented facts, mark inferences). If the section depends on another (for example, a changed Promise may affect Objections), mention it and offer to update that one separately; do not change it silently.
4. Show the new section and get approval.
5. Edit **only that section's block** (from its `## ` heading up to the next `## ` heading) in the file. Keep every other byte of the file identical: do not reformat, reorder, re-wrap or fix other sections.
6. Run the heading check from step 6 above and report the result.

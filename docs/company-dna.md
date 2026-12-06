# company_dna.md

The company DNA is the single document that tells Open Sonar who you are, what you sell and how you talk. Every follow-up draft is grounded in it: without it, the agent would write generic messages. With it, each message uses your offer, your proof and your tone, and respects what you must never say.

Default location: `workspace/company_dna.md` (gitignored; it is your data, never commit it).

Create it with the `sonar-dna` skill, either from a niche template in [`templates/`](../templates/README.md) or from a 5-question wizard.

## Convention: headings are canonical keys

- The `## ` headings are always in **English**, exactly as listed below. They are keys that tools and skills look for (`checkDna` in `src/core/context/dna.ts`; matching is case-insensitive).
- The **content** is written in your language (the templates are in Brazilian Portuguese).
- Do not rename, translate or remove a `## ` heading. You can add extra sections after the required ones.

## Sections

| Heading                | What goes in it                                                              | Why it matters for follow-ups                                              |
| ---------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `## Company`           | Name, what you do, city or region, size, positioning.                        | Signs the message correctly and avoids describing the company wrongly.     |
| `## Offer`             | What you sell, formats, price range, next step (call, diagnosis, trial).     | Gives every message a concrete, low-friction call to action.               |
| `## Promise`           | The result you promise and in what timeframe, with honest limits.            | Keeps the follow-up about an outcome, not about features.                  |
| `## Unique Mechanism`  | How you deliver the result differently from competitors.                     | The "why you" that makes a follow-up more than a reminder.                 |
| `## Ideal Customer (ICP)` | Segment, size, decision maker, buying triggers.                           | Lets the agent judge which news about a lead is relevant to you.           |
| `## Social Proof`      | Cases, numbers, testimonials, certifications that you can cite truthfully.   | Credibility; the agent only cites what is written here, never invents.     |
| `## Objections`        | Why leads hesitate or do not buy, with the honest answer.                    | Follow-ups can address the real blocker before the lead raises it.         |
| `## Tone of Voice`     | Register, vocabulary, message length, what to avoid.                         | Drafts sound like you, not like a template.                                |
| `## SPIN Matrix`       | Per stage (`### Situation`, `### Problem`, `### Implication`, `### Need-payoff`): questions to ask and triggers or news angles that fit. | Connects a fresh piece of news about the lead to the right question.       |
| `## Do Not Say`        | Forbidden claims, compliance limits, sensitive topics.                       | Hard guardrail; the agent never writes anything that violates it.          |
| `## Follow-up Angles`  | Which kinds of news and content are relevant to reopen a conversation.       | Tells research what to look for and when a reason to write is legitimate.  |

## Annotated short example

```markdown
## Company
<!-- Who you are. One short paragraph. -->
Studio Aurora is a 6-person web design studio in Recife that builds sites for dental clinics.

## Offer
<!-- What you sell and the next step. -->
Clinic website in 21 days, from R$ 4,800. Next step: a free 20-minute diagnosis of the current site.

## Promise
<!-- Outcome + timeframe, no guarantees you cannot keep. -->
A site that is live in 21 days and ready to receive appointment requests from Google.

## Unique Mechanism
<!-- How, in a way others do not. -->
We write every page from real patient questions collected at the clinic's reception.

## Ideal Customer (ICP)
Dental clinics with 2 to 10 chairs, run by the owner-dentist, with an outdated or no site.

## Social Proof
<!-- Only facts you can show. Mark unknowns as (inferred - confirm). -->
- Clinica Sorriso: appointment requests from the site went from 4 to 19 per month in 90 days.

## Objections
- "My patients come by referral." -> Referral patients still check Google before booking.

## Tone of Voice
Warm and direct, short messages (under 90 words), no jargon, no exclamation marks.

## SPIN Matrix
### Situation
- Questions: How do new patients find you today?
- Triggers: clinic opened a new unit; changed address.
### Problem
- Questions: How many contacts come from the site per month?
- Triggers: site is not mobile friendly.
### Implication
- Questions: What does an empty chair cost you per day?
- Triggers: competitor opened nearby.
### Need-payoff
- Questions: If the site brought 10 more requests a month, what would that change?
- Triggers: clinic announced a new specialty.

## Do Not Say
- Do not promise a number of new patients.
- Do not mention competitors by name.

## Follow-up Angles
- New specialty or equipment announced by the clinic.
- Changes in Google Business Profile rules for health professionals.
```

## Validation

A complete DNA has every `## ` heading above. The check is a simple heading match, available in code as `checkDna(markdown)` (returns `{ missing: string[] }`). A CLI validator may come later; until then the `sonar-dna` skill checks the headings against this document before saving.

A complete document is not necessarily a good one: placeholders such as `{{double braces}}` in a template must be replaced with your real facts, and anything marked `(inferred - confirm)` should be confirmed or removed.

## Updating

Edit one section at a time. The `sonar-dna` skill supports incremental updates: it changes only the section you pick and leaves the rest of the file byte-identical.

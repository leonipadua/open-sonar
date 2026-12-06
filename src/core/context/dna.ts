export interface DnaSection {
  id: string;
  heading: string;
  purpose: string;
}

/** Canonical skeleton of `company_dna.md`. Headings are keys: keep them in English. */
export const DNA_SECTIONS: readonly DnaSection[] = [
  {
    id: "company",
    heading: "Company",
    purpose: "Who you are: name, what you do, where you operate, size and positioning.",
  },
  {
    id: "offer",
    heading: "Offer",
    purpose: "What you sell, in what formats, at what price range and with what next step.",
  },
  {
    id: "promise",
    heading: "Promise",
    purpose: "The result you promise and in what timeframe, without guaranteeing the impossible.",
  },
  {
    id: "unique-mechanism",
    heading: "Unique Mechanism",
    purpose: "How you deliver the result in a way competitors do not.",
  },
  {
    id: "icp",
    heading: "Ideal Customer (ICP)",
    purpose: "Who buys best: segment, size, role of the decision maker and buying triggers.",
  },
  {
    id: "social-proof",
    heading: "Social Proof",
    purpose: "Cases, numbers, testimonials and certifications that can be cited truthfully.",
  },
  {
    id: "objections",
    heading: "Objections",
    purpose: "Why leads hesitate or do not buy, and the honest answer to each reason.",
  },
  {
    id: "tone-of-voice",
    heading: "Tone of Voice",
    purpose: "How messages should sound: register, vocabulary, length and what to avoid.",
  },
  {
    id: "spin-matrix",
    heading: "SPIN Matrix",
    purpose:
      "Per stage (Situation, Problem, Implication, Need-payoff): questions to ask and triggers or news angles that fit.",
  },
  {
    id: "do-not-say",
    heading: "Do Not Say",
    purpose: "Forbidden claims, compliance limits and topics to stay away from.",
  },
  {
    id: "follow-up-angles",
    heading: "Follow-up Angles",
    purpose: "Which kinds of news and content are relevant to reopen a conversation.",
  },
];

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Reports the required `## ` headings that are not present (case-insensitive). */
export function checkDna(markdown: string): { missing: string[] } {
  const present = new Set<string>();
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^##[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    if (match) present.add(normalize(match[1]));
  }
  const missing: string[] = [];
  for (const section of DNA_SECTIONS) {
    if (!present.has(normalize(section.heading))) missing.push(section.heading);
  }
  return { missing };
}

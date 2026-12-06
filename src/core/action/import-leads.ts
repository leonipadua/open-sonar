import { normalizePhone, phoneKey } from "../ingestion/index.ts";
import type { LeadDraft } from "../ingestion/index.ts";
import { listLeads, slugify, writeLead } from "../context/index.ts";
import type { Lead } from "../context/index.ts";

export type ImportLeadsResult = {
  /** Slugs of the leads that were created. */
  created: string[];
  skipped: { name: string; reason: string }[];
};

/** Creates leads from drafts, skipping duplicates by normalized phone or lowercased email. */
export function importLeadDrafts(drafts: LeadDraft[], workspaceDir?: string): ImportLeadsResult {
  const existing = listLeads(workspaceDir);
  const phones = new Set(existing.flatMap((lead) => (lead.phone ? [phoneKey(lead.phone)] : [])));
  const emails = new Set(
    existing.flatMap((lead) => (lead.email ? [lead.email.toLowerCase()] : [])),
  );
  const created: string[] = [];
  const skipped: { name: string; reason: string }[] = [];

  for (const draft of drafts) {
    const name = draft.name?.trim();
    if (!name) {
      skipped.push({ name: "(no name)", reason: "missing name" });
      continue;
    }
    const phone = draft.phone ? normalizePhone(draft.phone) : "";
    const email = draft.email?.trim().toLowerCase() ?? "";
    if (phone && phones.has(phoneKey(phone))) {
      skipped.push({ name, reason: "duplicate phone" });
      continue;
    }
    if (email && emails.has(email)) {
      skipped.push({ name, reason: "duplicate email" });
      continue;
    }
    const lead: Lead = {
      slug: slugify(name, workspaceDir),
      name,
      created_at: new Date().toISOString(),
    };
    if (phone) lead.phone = phone;
    if (email) lead.email = draft.email?.trim();
    for (const field of ["company", "role", "source", "notes"] as const) {
      const value = draft[field]?.trim();
      if (value) lead[field] = value;
    }
    created.push(writeLead(lead, workspaceDir).slug);
    if (phone) phones.add(phoneKey(phone));
    if (email) emails.add(email);
  }
  return { created, skipped };
}

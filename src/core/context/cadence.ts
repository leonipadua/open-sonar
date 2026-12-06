import { z } from "zod";
import { readConfig } from "./config.ts";
import { readHistory } from "./history.ts";
import { listLeads, readLead, writeLead } from "./leads.ts";
import type { HistoryEvent, Lead } from "./schemas.ts";

export const Cadence = z.object({
  steps: z.array(z.number().int().min(1)).default([2, 5, 12]),
  thenEveryDays: z.number().int().min(1).default(30),
});
export type Cadence = z.infer<typeof Cadence>;

export type RecomputeResult = {
  slug: string;
  old: string | null;
  new: string | null;
  changed: boolean;
};

/**
 * The effective cadence from workspace/config.json (`cadence.steps`, `cadence.thenEveryDays`).
 * Missing or partial config falls back to D+2, D+5, D+12, then every 30 days.
 */
export function readCadence(workspaceDir?: string): Cadence {
  const config: Record<string, unknown> = readConfig(workspaceDir);
  return Cadence.parse(config.cadence ?? {});
}

function day(value: string | Date): string {
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, dayOfMonth + days)).toISOString().slice(0, 10);
}

function lastEventAt(history: HistoryEvent[], type: HistoryEvent["type"]): string | undefined {
  return history
    .filter((event) => event.type === type)
    .map((event) => event.at)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1);
}

/** True when the lead replied after our last message (or never received one). */
function awaitingHuman(history: HistoryEvent[]): boolean {
  const lastReply = lastEventAt(history, "replied");
  if (lastReply === undefined) return false;
  const lastSent = lastEventAt(history, "sent");
  return lastSent === undefined || Date.parse(lastReply) > Date.parse(lastSent);
}

/**
 * Next follow-up date (`YYYY-MM-DD`) for a lead, or null when the cadence has nothing to schedule.
 *
 * - Opted out: null.
 * - A `replied` event after the last `sent`: null. A human-led conversation is happening, so the
 *   cadence pauses until the manager sets a date (`sonar cadence set`).
 * - No `sent` yet: the `created_at` date (due for first contact, never later than today).
 * - Otherwise: last sent date + `steps[n - 1]` days, where n is the number of `sent` events.
 *   Past the last step it is `thenEveryDays`.
 */
export function nextFollowupAt(
  lead: Lead,
  history: HistoryEvent[],
  cadence: Cadence,
  now: Date = new Date(),
): string | null {
  if (history.some((event) => event.type === "opted_out")) return null;
  if (awaitingHuman(history)) return null;
  const sent = history.filter((event) => event.type === "sent");
  const lastSent = lastEventAt(history, "sent");
  if (sent.length === 0 || lastSent === undefined) {
    const created = day(lead.created_at);
    const today = day(now);
    return created < today ? created : today;
  }
  const interval = cadence.steps[sent.length - 1] ?? cadence.thenEveryDays;
  return addDays(day(lastSent), interval);
}

function withFollowup(lead: Lead, date: string | null): Lead {
  const copy: Lead = { ...lead };
  if (date === null) delete copy.next_followup_at;
  else copy.next_followup_at = date;
  return copy;
}

/**
 * Recomputes one lead and writes `next_followup_at` into profile.md (the key is removed when null).
 * Exception: while the cadence is paused by a reply, a date the manager set after that reply is
 * kept, so `cadence set` survives `cadence recompute --all`.
 */
export function recomputeLead(
  slug: string,
  cadence: Cadence,
  now: Date = new Date(),
  workspaceDir?: string,
): RecomputeResult {
  const lead = readLead(slug, workspaceDir);
  const history = readHistory(slug, workspaceDir);
  const old = lead.next_followup_at ?? null;
  let next = nextFollowupAt(lead, history, cadence, now);
  const lastReply = lastEventAt(history, "replied");
  const optedOut = history.some((event) => event.type === "opted_out");
  if (next === null && !optedOut && old !== null && lastReply !== undefined) {
    if (Date.parse(old) > Date.parse(lastReply)) next = old;
  }
  if (next !== old) writeLead(withFollowup(lead, next), workspaceDir);
  return { slug, old, new: next, changed: next !== old };
}

export function recomputeAll(
  cadence: Cadence,
  now: Date = new Date(),
  workspaceDir?: string,
): RecomputeResult[] {
  return listLeads(workspaceDir).map((lead) =>
    recomputeLead(lead.slug, cadence, now, workspaceDir),
  );
}

/** Manual override: sets `next_followup_at` to a date, or removes it with null. */
export function setFollowup(slug: string, date: string | null, workspaceDir?: string): Lead {
  if (date !== null) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && day(date) === date;
    if (!valid) throw new Error(`Invalid date: ${date} (use YYYY-MM-DD or "none")`);
  }
  return writeLead(withFollowup(readLead(slug, workspaceDir), date), workspaceDir);
}

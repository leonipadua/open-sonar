import { listLeads, readHistory } from "../../context/index.ts";
import type { HistoryEvent } from "../../context/index.ts";

export type QueueItem = {
  slug: string;
  name: string;
  phone: string;
  batch: string;
  message: string;
};

type Approved = Extract<HistoryEvent, { type: "approved" }>;

/** The latest approved message that has no later `sent` with the same text, or undefined. */
export function pendingApproval(events: HistoryEvent[]): Approved | undefined {
  let index = -1;
  events.forEach((event, i) => {
    if (event.type === "approved") index = i;
  });
  if (index === -1) return undefined;
  const approved = events[index] as Approved;
  const alreadySent = events
    .slice(index + 1)
    .some((event) => event.type === "sent" && event.message === approved.message);
  return alreadySent ? undefined : approved;
}

/** Approved, not yet sent, not opted out, with a phone number. Nothing else is ever sent. */
export function sendQueue(workspaceDir?: string): QueueItem[] {
  const items: QueueItem[] = [];
  for (const lead of listLeads(workspaceDir)) {
    const phone = lead.phone?.trim();
    if (!phone) continue;
    const events = readHistory(lead.slug, workspaceDir);
    if (events.some((event) => event.type === "opted_out")) continue;
    const approved = pendingApproval(events);
    if (!approved) continue;
    items.push({
      slug: lead.slug,
      name: lead.name,
      phone,
      batch: approved.batch,
      message: approved.message,
    });
  }
  return items;
}

/** The `source_url` of the draft behind an approved message (same batch, same text first). */
export function sourceUrlFor(
  events: HistoryEvent[],
  batch: string,
  message: string,
): string | undefined {
  const drafts = events.flatMap((event) =>
    event.type === "drafted" && event.batch === batch ? [event] : [],
  );
  const exact = drafts.filter((draft) => draft.message === message);
  return (exact.at(-1) ?? drafts.at(-1))?.source_url;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** `sent` events recorded today (local time) across all leads. */
export function sentToday(workspaceDir?: string, now: Date = new Date()): number {
  let count = 0;
  for (const lead of listLeads(workspaceDir)) {
    for (const event of readHistory(lead.slug, workspaceDir)) {
      if (event.type === "sent" && sameDay(new Date(event.at), now)) count++;
    }
  }
  return count;
}

export function remainingToday(
  limit: number,
  workspaceDir?: string,
  now: Date = new Date(),
): number {
  return Math.max(0, limit - sentToday(workspaceDir, now));
}

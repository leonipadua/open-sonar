import { listBatches } from "@/core/action";
import { listLeads, readHistory } from "@/core/context";
import type { HistoryEvent, Lead } from "@/core/context";

export type BatchFile = { date: string; file: string };

export type LeadRow = {
  lead: Lead;
  lastEvent: HistoryEvent | null;
  optedOut: boolean;
};

function latest(events: HistoryEvent[]): HistoryEvent | null {
  let last: HistoryEvent | null = null;
  for (const event of events) {
    if (!last || Date.parse(event.at) >= Date.parse(last.at)) last = event;
  }
  return last;
}

export function loadLeadRows(): LeadRow[] {
  return listLeads().map((lead) => {
    const events = readHistory(lead.slug);
    return {
      lead,
      lastEvent: latest(events),
      optedOut: events.some((event) => event.type === "opted_out"),
    };
  });
}

export type Overview = {
  total: number;
  dueToday: LeadRow[];
  nextWeek: LeadRow[];
  lastBatch: BatchFile | null;
};

function lastBatchFile(): BatchFile | null {
  const date = listBatches()[0];
  return date ? { date, file: `batch_followups_${date}.md` } : null;
}

function byFollowup(a: LeadRow, b: LeadRow): number {
  return Date.parse(a.lead.next_followup_at ?? "") - Date.parse(b.lead.next_followup_at ?? "");
}

/** Due = follow-up up to the end of today (overdue included); next 7 days = the week after. */
export function loadOverview(now: Date = new Date()): Overview {
  const rows = loadLeadRows();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const endOfWeek = new Date(endOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);
  const active = rows.filter((row) => !row.optedOut && row.lead.next_followup_at !== undefined);
  const time = (row: LeadRow) => Date.parse(row.lead.next_followup_at ?? "");
  const end = endOfToday.getTime();
  const week = endOfWeek.getTime();
  return {
    total: rows.length,
    dueToday: active.filter((row) => time(row) <= end).sort(byFollowup),
    nextWeek: active.filter((row) => time(row) > end && time(row) <= week).sort(byFollowup),
    lastBatch: lastBatchFile(),
  };
}

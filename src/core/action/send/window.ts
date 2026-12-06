import type { HistoryEvent } from "../../context/index.ts";

/** WhatsApp customer service window: free text is allowed for 24h after the lead last wrote. */
export const WINDOW_MS = 24 * 60 * 60 * 1000;

export type WindowState = "open" | "closed";
export type CloudPlan = "text" | "template" | "blocked";

/** The `at` of the lead's latest `replied` event, or undefined when they never answered. */
export function lastInboundAt(events: HistoryEvent[]): string | undefined {
  let latest: string | undefined;
  for (const event of events) {
    if (event.type !== "replied") continue;
    if (latest === undefined || Date.parse(event.at) > Date.parse(latest)) latest = event.at;
  }
  return latest;
}

export function windowState(lastInbound: string | undefined, now: Date): WindowState {
  if (lastInbound === undefined) return "closed";
  const elapsed = now.getTime() - Date.parse(lastInbound);
  return Number.isNaN(elapsed) || elapsed < 0 || elapsed >= WINDOW_MS ? "closed" : "open";
}

/** The template already went out for this approval; the draft waits for the lead's reply. */
export class AwaitingReplyError extends Error {
  constructor(phone: string) {
    super(`${phone} already got the re-engagement template; waiting for a reply.`);
    this.name = "AwaitingReplyError";
  }
}

/** The `message` recorded on `sent` when only the template reached the lead. */
export function templateMarker(templateName: string): string {
  return `[template: ${templateName}]`;
}

/** What the Cloud API will do for a lead: the approved text, only the template, or nothing. */
export function planFor(state: WindowState, templateName: string | null): CloudPlan {
  if (state === "open") return "text";
  return templateName ? "template" : "blocked";
}

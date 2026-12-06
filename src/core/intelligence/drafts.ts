import { appendEvent, readHistory, seen } from "../context/index.ts";
import type { SpinStageName } from "./spin.ts";

export const MAX_MESSAGE_CHARS = 700;

export type Draft = {
  message: string;
  source_url?: string;
  spin_stage: SpinStageName;
  rationale: string;
};

export type DraftStatus = "recorded" | "opted-out" | "already-sent" | "invalid";

export type DraftResult = { status: DraftStatus; problems?: string[] };

const PLACEHOLDER = /\{\{|\}\}|\[(nome|name|empresa|company|lead|cliente)\]/i;

function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Returns the list of problems; an empty list means the draft is valid. */
export function validateDraft(draft: Draft): string[] {
  const problems: string[] = [];
  const message = draft.message.trim();
  if (message === "") problems.push("message is empty");
  if (message.length > MAX_MESSAGE_CHARS) {
    problems.push(`message has ${message.length} characters (max ${MAX_MESSAGE_CHARS})`);
  }
  if (PLACEHOLDER.test(draft.message)) problems.push("message contains a placeholder");
  if (draft.rationale.trim() === "") problems.push("rationale is empty");
  if (draft.source_url !== undefined && !isHttpUrl(draft.source_url)) {
    problems.push("source_url is not a valid http(s) URL");
  }
  return problems;
}

/** Local date as YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Appends a `drafted` event unless the lead opted out, the source was already sent to this
 * lead, or the draft is invalid. Nothing is written in those cases. Nothing is ever sent here.
 */
export function recordDraft(
  slug: string,
  draft: Draft,
  batch: string = today(),
  workspaceDir?: string,
): DraftResult {
  if (readHistory(slug, workspaceDir).some((event) => event.type === "opted_out")) {
    return { status: "opted-out" };
  }
  if (draft.source_url !== undefined && isHttpUrl(draft.source_url)) {
    if (seen(slug, { url: draft.source_url }, workspaceDir).sent) {
      return { status: "already-sent" };
    }
  }
  const problems = validateDraft(draft);
  if (problems.length > 0) return { status: "invalid", problems };
  appendEvent(
    slug,
    {
      type: "drafted",
      at: new Date().toISOString(),
      message: draft.message.trim(),
      ...(draft.source_url ? { source_url: draft.source_url } : {}),
      spin_stage: draft.spin_stage,
      rationale: draft.rationale.trim(),
      batch,
    },
    workspaceDir,
  );
  return { status: "recorded" };
}

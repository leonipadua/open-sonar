import { appendEvent, contentHash, readHistory, seen } from "../context/index.ts";
import type { Config } from "../context/index.ts";

export type Finding = {
  url: string;
  title: string;
  summary: string;
  relevance: number;
  published_at?: string;
  /** Full text of the source, when available; hashed instead of the summary. */
  content?: string;
};

export type RecordStatus = "recorded" | "duplicate" | "already-sent";

/**
 * Records a `researched` event unless the source was already sent to this lead
 * ("already-sent") or already researched ("duplicate"). Nothing is appended in those cases.
 */
export function recordFinding(
  slug: string,
  finding: Finding,
  workspaceDir?: string,
): { status: RecordStatus } {
  const body = finding.content ?? finding.summary;
  const result = seen(slug, { url: finding.url, content: body }, workspaceDir);
  if (result.sent) return { status: "already-sent" };
  if (result.researched) return { status: "duplicate" };
  appendEvent(
    slug,
    {
      type: "researched",
      at: new Date().toISOString(),
      url: finding.url,
      title: finding.title,
      ...(finding.published_at ? { published_at: finding.published_at } : {}),
      summary: finding.summary,
      relevance: finding.relevance,
      content_hash: contentHash(body),
    },
    workspaceDir,
  );
  return { status: "recorded" };
}

export type SearchBudget = { used: number; max: number; remaining: number };

/**
 * Heuristic: the history does not log searches, only findings. We count `researched` events
 * whose `at` falls on the same UTC day as `now`. Searches that found nothing are not counted.
 */
export function searchBudget(
  slug: string,
  config: Config,
  now: Date = new Date(),
  workspaceDir?: string,
): SearchBudget {
  const day = now.toISOString().slice(0, 10);
  const used = readHistory(slug, workspaceDir).filter(
    (event) => event.type === "researched" && event.at.slice(0, 10) === day,
  ).length;
  const max = config.research.maxSearchesPerLead;
  return { used, max, remaining: Math.max(0, max - used) };
}

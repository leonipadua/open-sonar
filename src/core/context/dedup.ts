import { createHash } from "node:crypto";
import { readHistory } from "./history.ts";

const TRACKING_PARAMS = /^(utm_.*|fbclid|gclid)$/i;

export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed.toLowerCase();
  }
  parsed.hash = "";
  parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) parsed.searchParams.delete(key);
  }
  const search = parsed.searchParams.toString();
  const path = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.protocol}//${parsed.host}${path}${search ? `?${search}` : ""}`;
}

export function contentHash(text: string): string {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  return createHash("sha256").update(normalized).digest("hex");
}

export type SeenResult = { researched: boolean; sent: boolean };

/** Drafts never count as sent: only `sent` events do. */
export function seen(
  slug: string,
  query: { url?: string; content?: string },
  workspaceDir?: string,
): SeenResult {
  const url = query.url === undefined ? undefined : normalizeUrl(query.url);
  const hash = query.content === undefined ? undefined : contentHash(query.content);
  const result: SeenResult = { researched: false, sent: false };
  for (const event of readHistory(slug, workspaceDir)) {
    if (event.type === "researched") {
      if (
        (url !== undefined && normalizeUrl(event.url) === url) ||
        (hash !== undefined && event.content_hash === hash)
      ) {
        result.researched = true;
      }
    } else if (event.type === "sent") {
      if (
        (url !== undefined &&
          event.source_url !== undefined &&
          normalizeUrl(event.source_url) === url) ||
        (hash !== undefined && contentHash(event.message) === hash)
      ) {
        result.sent = true;
      }
    }
  }
  return result;
}

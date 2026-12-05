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
  const history = readHistory(slug, workspaceDir);
  // Content hash of each researched source, so a `sent` event (which only stores the source
  // URL) also matches the same article republished under another URL.
  const hashByUrl = new Map<string, string>();
  for (const event of history) {
    if (event.type !== "researched") continue;
    hashByUrl.set(normalizeUrl(event.url), event.content_hash);
    if (
      (url !== undefined && normalizeUrl(event.url) === url) ||
      (hash !== undefined && event.content_hash === hash)
    ) {
      result.researched = true;
    }
  }
  for (const event of history) {
    if (event.type !== "sent") continue;
    const source = event.source_url === undefined ? undefined : normalizeUrl(event.source_url);
    if (
      (url !== undefined && source === url) ||
      (hash !== undefined && source !== undefined && hashByUrl.get(source) === hash) ||
      (hash !== undefined && contentHash(event.message) === hash)
    ) {
      result.sent = true;
    }
  }
  return result;
}

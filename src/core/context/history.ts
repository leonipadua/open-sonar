import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { leadDir } from "./paths.ts";
import { HistoryEvent } from "./schemas.ts";

export function historyPath(slug: string, workspaceDir?: string): string {
  return join(leadDir(slug, workspaceDir), "history.jsonl");
}

/** Validates and appends one JSON line. Never rewrites existing lines. */
export function appendEvent(slug: string, event: unknown, workspaceDir?: string): HistoryEvent {
  const parsed = HistoryEvent.parse(event);
  mkdirSync(leadDir(slug, workspaceDir), { recursive: true });
  appendFileSync(historyPath(slug, workspaceDir), `${JSON.stringify(parsed)}\n`, "utf8");
  return parsed;
}

export function readHistory(slug: string, workspaceDir?: string): HistoryEvent[] {
  const file = historyPath(slug, workspaceDir);
  if (!existsSync(file)) return [];
  const events: HistoryEvent[] = [];
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, index) => {
      if (line.trim() === "") return;
      try {
        events.push(HistoryEvent.parse(JSON.parse(line)));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`${file}: invalid event on line ${index + 1}: ${reason}`, { cause: error });
      }
    });
  return events;
}

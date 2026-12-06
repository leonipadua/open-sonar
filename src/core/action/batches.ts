import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { workspaceRoot } from "../context/index.ts";

export type BatchFile = { date: string; file: string };

/** Approval batches (workspace/batches/batch_followups_YYYY-MM-DD.md), newest first. */
export function listBatches(workspaceDir?: string): BatchFile[] {
  const dir = join(workspaceRoot(workspaceDir), "batches");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .flatMap((file) => {
      const match = /^batch_followups_(\d{4}-\d{2}-\d{2})\.md$/.exec(file);
      return match ? [{ date: match[1], file }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

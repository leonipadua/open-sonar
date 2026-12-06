import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import {
  mapColumns,
  normalizeFile,
  rowsToLeadDrafts,
  SUPPORTED_EXTENSIONS,
  UnsupportedFormatError,
} from "../ingestion/index.ts";
import type { LeadField } from "../ingestion/index.ts";
import { workspaceRoot } from "../context/index.ts";
import { importLeadDrafts } from "./import-leads.ts";
import type { ImportLeadsResult } from "./import-leads.ts";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const PREVIEW_ROWS = 5;

/** Keeps only the file name (never a client path), ASCII letters, digits, dot, dash, underscore. */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const lowered = extname(base).toLowerCase();
  const ext = /^\.[a-z0-9]+$/.test(lowered) ? lowered : "";
  const stem = base.slice(0, base.length - extname(base).length);
  const ascii = stem.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const dashed = ascii.replace(/[^a-zA-Z0-9._-]+/g, "-");
  const trimmed = dashed.replace(/^[-.]+|[-.]+$/g, "");
  return `${trimmed.slice(0, 80) || "arquivo"}${ext}`;
}

/** Saves an uploaded file as workspace/inbox/<timestamp>-<safe-name>; returns the stored name. */
export function saveToInbox(name: string, bytes: Uint8Array, workspaceDir?: string): string {
  const safe = sanitizeFileName(name);
  const extension = extname(safe).toLowerCase();
  if (!(SUPPORTED_EXTENSIONS as readonly string[]).includes(extension)) {
    throw new UnsupportedFormatError(extension);
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("File too large (limit: 10 MB).");
  }
  const inbox = join(workspaceRoot(workspaceDir), "inbox");
  mkdirSync(inbox, { recursive: true });
  const stored = `${new Date().toISOString().replace(/[:.]/g, "-")}-${safe}`;
  writeFileSync(join(inbox, stored), bytes);
  return stored;
}

function inboxPath(stored: string, workspaceDir?: string): string {
  if (stored !== basename(stored) || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(stored)) {
    throw new Error("Invalid inbox file name.");
  }
  const path = join(workspaceRoot(workspaceDir), "inbox", stored);
  if (!existsSync(path)) throw new Error("Inbox file not found.");
  return path;
}

export type InboxPreview =
  | { kind: "text"; normalizedPath: string }
  | {
      kind: "table";
      normalizedPath: string;
      headers: string[];
      rowCount: number;
      previewRows: string[][];
      /** Lead field -> index of the detected column. */
      mapping: Partial<Record<LeadField, number>>;
    };

/** Normalizes an inbox file into workspace/normalized and, for tables, detects the columns. */
export async function previewInboxFile(
  stored: string,
  workspaceDir?: string,
): Promise<InboxPreview> {
  const result = await normalizeFile(inboxPath(stored, workspaceDir));
  const outDir = join(workspaceRoot(workspaceDir), "normalized");
  mkdirSync(outDir, { recursive: true });
  const outName = `${basename(stored, extname(stored))}.md`;
  writeFileSync(join(outDir, outName), result.markdown, "utf8");
  const normalizedPath = `workspace/normalized/${outName}`;
  if (result.kind === "text" || !result.table) return { kind: "text", normalizedPath };
  return {
    kind: "table",
    normalizedPath,
    headers: result.table.headers,
    rowCount: result.table.rows.length,
    previewRows: result.table.rows.slice(0, PREVIEW_ROWS),
    mapping: mapColumns(result.table.headers).mapping,
  };
}

/** Imports an inbox table using a (possibly user-adjusted) mapping from lead field to column. */
export async function importInboxTable(
  stored: string,
  mapping: Partial<Record<LeadField, number>>,
  workspaceDir?: string,
): Promise<ImportLeadsResult> {
  const result = await normalizeFile(inboxPath(stored, workspaceDir));
  if (!result.table) throw new Error("This file is not a table.");
  const width = result.table.headers.length;
  for (const index of Object.values(mapping)) {
    if (index === undefined) continue;
    if (!Number.isInteger(index) || index < 0 || index >= width) {
      throw new Error("Invalid column mapping.");
    }
  }
  if (
    mapping.name === undefined &&
    mapping.company === undefined &&
    mapping.email === undefined &&
    mapping.phone === undefined
  ) {
    throw new Error("Map at least one of: name, company, email, phone.");
  }
  return importLeadDrafts(rowsToLeadDrafts(result.table, mapping), workspaceDir);
}

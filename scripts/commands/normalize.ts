import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import {
  mapColumns,
  normalizeFile,
  normalizePhone,
  phoneKey,
  rowsToLeadDrafts,
  UnsupportedFormatError,
} from "../../src/core/ingestion/index.ts";
import type { LeadDraft, LeadField } from "../../src/core/ingestion/index.ts";
import { listLeads, slugify, workspaceRoot, writeLead } from "../../src/core/context/index.ts";
import type { Lead } from "../../src/core/context/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar normalize <file> [--out <dir>] [--import] [--json]",
  "       sonar normalize --import-json <drafts.json> [--json]",
  "",
  "  <file>               xlsx, csv, pdf, docx, txt or md; writes workspace/normalized/<name>.md",
  "  --out <dir>          write the Markdown here instead of workspace/normalized",
  "  --import             tables only: create leads from the detected column mapping",
  "  --import-json <f>    create leads from a JSON array of drafts (free-text flow)",
  "  --json               machine-readable output",
].join("\n");

const DRAFT_FIELDS = ["phone", "email", "company", "role", "source", "notes"] as const;

export type ImportResult = {
  created: Lead[];
  skipped: { name: string; reason: string }[];
};

/** Creates leads from drafts, skipping duplicates by normalized phone or lowercased email. */
export function importDrafts(drafts: LeadDraft[], workspaceDir?: string): ImportResult {
  const existing = listLeads(workspaceDir);
  const phones = new Set(existing.flatMap((lead) => (lead.phone ? [phoneKey(lead.phone)] : [])));
  const emails = new Set(
    existing.flatMap((lead) => (lead.email ? [lead.email.toLowerCase()] : [])),
  );
  const created: Lead[] = [];
  const skipped: { name: string; reason: string }[] = [];

  for (const draft of drafts) {
    const name = draft.name?.trim();
    if (!name) {
      skipped.push({ name: "(no name)", reason: "missing name" });
      continue;
    }
    const phone = draft.phone ? normalizePhone(draft.phone) : "";
    const email = draft.email?.trim().toLowerCase() ?? "";
    if (phone && phones.has(phoneKey(phone))) {
      skipped.push({ name, reason: "duplicate phone" });
      continue;
    }
    if (email && emails.has(email)) {
      skipped.push({ name, reason: "duplicate email" });
      continue;
    }
    const lead: Lead = {
      slug: slugify(name, workspaceDir),
      name,
      created_at: new Date().toISOString(),
    };
    if (phone) lead.phone = phone;
    if (email) lead.email = draft.email?.trim();
    for (const field of ["company", "role", "source", "notes"] as const) {
      const value = draft[field]?.trim();
      if (value) lead[field] = value;
    }
    created.push(writeLead(lead, workspaceDir));
    if (phone) phones.add(phoneKey(phone));
    if (email) emails.add(email);
  }
  return { created, skipped };
}

export type NormalizeOutput = {
  path: string;
  kind: "table" | "text";
  headers?: string[];
  rowCount?: number;
  mapping?: Partial<Record<LeadField, string>>;
  unmapped?: string[];
  drafts?: LeadDraft[];
};

/** Normalizes a file into <outDir>/<basename>.md (default: workspace/normalized). */
export async function normalizeToWorkspace(
  file: string,
  options: { outDir?: string; workspaceDir?: string } = {},
): Promise<NormalizeOutput> {
  const result = await normalizeFile(resolve(file));
  const defaultOut = join(workspaceRoot(options.workspaceDir), "normalized");
  const outDir = resolve(options.outDir ?? defaultOut);
  mkdirSync(outDir, { recursive: true });
  const path = join(outDir, `${basename(file, extname(file))}.md`);
  writeFileSync(path, result.markdown, "utf8");
  if (result.kind === "text" || !result.table) return { path, kind: "text" };

  const { mapping, unmapped } = mapColumns(result.table.headers);
  const named: Partial<Record<LeadField, string>> = {};
  for (const [field, index] of Object.entries(mapping) as [LeadField, number][]) {
    named[field] = result.table.headers[index];
  }
  return {
    path,
    kind: "table",
    headers: result.table.headers,
    rowCount: result.table.rows.length,
    mapping: named,
    unmapped,
    drafts: rowsToLeadDrafts(result.table, mapping),
  };
}

/** Validates the JSON the agent writes for free-text imports. */
export function parseDraftsJson(text: string): LeadDraft[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error("Drafts JSON must be an array of objects.");
  return data.map((item, i) => {
    if (typeof item !== "object" || item === null) {
      throw new Error(`Draft ${i + 1} is not an object.`);
    }
    const record = item as Record<string, unknown>;
    if (typeof record.name !== "string" || record.name.trim() === "") {
      throw new Error(`Draft ${i + 1} has no name.`);
    }
    const draft: LeadDraft = { name: record.name };
    for (const field of DRAFT_FIELDS) {
      const value = record[field];
      if (typeof value === "string" && value.trim() !== "") draft[field] = value;
    }
    return draft;
  });
}

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function printImport(result: ImportResult, json: boolean): void {
  if (json) return;
  console.log(`Created ${result.created.length} lead(s), skipped ${result.skipped.length}.`);
  for (const item of result.skipped) console.log(`  skipped: ${item.name} (${item.reason})`);
}

async function run(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const importJson = flag(args, "--import-json");

  if (importJson !== undefined) {
    const result = importDrafts(parseDraftsJson(readFileSync(resolve(importJson), "utf8")));
    if (json) console.log(JSON.stringify({ created: result.created, skipped: result.skipped }));
    printImport(result, json);
    return 0;
  }

  const valueFlags = ["--out", "--import-json"];
  const file = args.find((arg, i) => !arg.startsWith("--") && !valueFlags.includes(args[i - 1]));
  if (!file) {
    console.error(USAGE);
    return 1;
  }

  let output: NormalizeOutput;
  try {
    output = await normalizeToWorkspace(file, { outDir: flag(args, "--out") });
  } catch (error) {
    if (error instanceof UnsupportedFormatError) {
      console.error(
        `${error.message}\nIf you can read this file natively, save a Markdown version to workspace/normalized/ yourself.`,
      );
      return 1;
    }
    throw error;
  }

  let imported: ImportResult | undefined;
  if (args.includes("--import")) {
    if (output.kind !== "table" || !output.drafts) {
      console.error("--import only works on tables (xlsx, csv). For free text, use --import-json.");
      return 1;
    }
    imported = importDrafts(output.drafts);
  }

  if (json) {
    const { drafts, ...rest } = output;
    console.log(
      JSON.stringify({
        ...rest,
        draftCount: drafts?.length,
        imported: imported && { created: imported.created, skipped: imported.skipped },
      }),
    );
    return 0;
  }

  console.log(`Wrote ${output.path} (${output.kind})`);
  if (output.kind === "table") {
    console.log(`Rows: ${output.rowCount}`);
    console.log("Detected columns:");
    for (const [field, header] of Object.entries(output.mapping ?? {})) {
      console.log(`  ${field} <- ${header}`);
    }
    console.log(`Unmapped columns: ${output.unmapped?.join(", ") || "(none)"}`);
  }
  if (imported) printImport(imported, false);
  return 0;
}

export const normalize: Command = {
  summary: "Convert a file to Markdown in workspace/normalized, map columns, import leads",
  run: async (args) => {
    try {
      return await run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

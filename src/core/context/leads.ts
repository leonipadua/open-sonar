import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readHistory } from "./history.ts";
import { leadDir, leadsDir } from "./paths.ts";
import { Lead } from "./schemas.ts";

/** Lowercase, accent-free, dash-separated; adds -2, -3... if the folder already exists. */
export function slugify(name: string, workspaceDir?: string): string {
  const base =
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "lead";
  let slug = base;
  for (let n = 2; existsSync(join(leadsDir(workspaceDir), slug)); n++) slug = `${base}-${n}`;
  return slug;
}

const FENCE = "---";

/** Flat `key: value` frontmatter; every value is JSON-encoded so strings are always quoted. */
export function serializeFrontmatter(data: Record<string, unknown>): string {
  const lines = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
  return [FENCE, ...lines, FENCE, ""].join("\n");
}

export function parseFrontmatter(text: string): { data: Record<string, unknown>; body: string } {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== FENCE) throw new Error("Missing frontmatter");
  const end = lines.indexOf(FENCE, 1);
  if (end === -1) throw new Error("Unterminated frontmatter");
  const data: Record<string, unknown> = {};
  for (const line of lines.slice(1, end)) {
    if (line.trim() === "") continue;
    const sep = line.indexOf(":");
    if (sep === -1) throw new Error(`Invalid frontmatter line: ${line}`);
    const key = line.slice(0, sep).trim();
    const raw = line.slice(sep + 1).trim();
    try {
      data[key] = JSON.parse(raw);
    } catch {
      data[key] = raw;
    }
  }
  return { data, body: lines.slice(end + 1).join("\n") };
}

function profilePath(slug: string, workspaceDir?: string): string {
  return join(leadDir(slug, workspaceDir), "profile.md");
}

export function writeLead(lead: Lead, workspaceDir?: string): Lead {
  const parsed = Lead.parse(lead);
  mkdirSync(leadDir(parsed.slug, workspaceDir), { recursive: true });
  writeFileSync(profilePath(parsed.slug, workspaceDir), serializeFrontmatter(parsed), "utf8");
  return parsed;
}

export function readLead(slug: string, workspaceDir?: string): Lead {
  const file = profilePath(slug, workspaceDir);
  if (!existsSync(file)) throw new Error(`Lead not found: ${slug}`);
  return Lead.parse(parseFrontmatter(readFileSync(file, "utf8")).data);
}

export function listLeads(workspaceDir?: string): Lead[] {
  const dir = leadsDir(workspaceDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, "profile.md")))
    .map((entry) => readLead(entry.name, workspaceDir))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

/** Leads whose follow-up is due, excluding anyone who opted out. */
export function dueLeads(now: Date = new Date(), workspaceDir?: string): Lead[] {
  return listLeads(workspaceDir).filter(
    (lead) =>
      lead.next_followup_at !== undefined &&
      Date.parse(lead.next_followup_at) <= now.getTime() &&
      !readHistory(lead.slug, workspaceDir).some((event) => event.type === "opted_out"),
  );
}

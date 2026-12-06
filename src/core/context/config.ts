import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { checkDna } from "./dna.ts";
import { leadsDir, workspaceRoot } from "./paths.ts";

export const Config = z.looseObject({
  agent: z.enum(["claude", "codex", "other"]).default("claude"),
  research: z
    .looseObject({
      maxSearchesPerLead: z.number().int().min(0).default(3),
      provider: z.enum(["native", "tavily"]).default("native"),
      minRelevance: z.number().min(0).max(1).default(0.6),
    })
    .prefault({}),
  sending: z
    .looseObject({
      mode: z.enum(["playwright", "claude-in-chrome", "coexistence"]).nullable().default(null),
      dailyLimit: z.number().int().min(1).default(30),
      minIntervalSeconds: z.number().int().min(0).default(45),
      maxIntervalSeconds: z.number().int().min(0).default(120),
    })
    .prefault({}),
  /** WhatsApp Cloud API (Coexistence). The token and phone number id live in `.env`. */
  coexistence: z
    .looseObject({
      apiVersion: z.string().default("v23.0"),
      templateName: z.string().nullable().default(null),
      templateLanguage: z.string().default("pt_BR"),
    })
    .prefault({}),
  cadence: z
    .looseObject({
      steps: z.array(z.number().int().min(1)).default([2, 5, 12]),
      thenEveryDays: z.number().int().min(1).default(30),
    })
    .prefault({}),
  setup: z.looseObject({ completedAt: z.string().optional() }).prefault({}),
});
export type Config = z.infer<typeof Config>;

function configFile(workspaceDir?: string): string {
  return join(workspaceRoot(workspaceDir), "config.json");
}

function readRaw(workspaceDir?: string): unknown {
  const file = configFile(workspaceDir);
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${file}: invalid JSON: ${reason}`, { cause: error });
  }
}

/** Reads workspace/config.json. A missing file yields all defaults; unknown keys are kept. */
export function readConfig(workspaceDir?: string): Config {
  return Config.parse(readRaw(workspaceDir));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepMerge(base: unknown, patch: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) out[key] = deepMerge(base[key], value);
  return out;
}

/** Deep-merges `partial` into workspace/config.json (arrays are replaced), validates and writes. */
export function writeConfig(partial: Record<string, unknown>, workspaceDir?: string): Config {
  const merged = Config.parse(deepMerge(readRaw(workspaceDir), partial));
  mkdirSync(workspaceRoot(workspaceDir), { recursive: true });
  writeFileSync(configFile(workspaceDir), `${JSON.stringify(merged, null, 2)}\n`);
  return merged;
}

/** Lists what is still not configured: `company_dna`, `sending.mode`, `leads`. */
export function missingSetup(config: Config, workspaceDir?: string): string[] {
  const missing: string[] = [];
  const dna = join(workspaceRoot(workspaceDir), "company_dna.md");
  if (!existsSync(dna) || checkDna(readFileSync(dna, "utf8")).missing.length > 0) {
    missing.push("company_dna");
  }
  if (config.sending.mode === null) missing.push("sending.mode");
  const leads = leadsDir(workspaceDir);
  const hasLead =
    existsSync(leads) && readdirSync(leads, { withFileTypes: true }).some((e) => e.isDirectory());
  if (!hasLead) missing.push("leads");
  return missing;
}

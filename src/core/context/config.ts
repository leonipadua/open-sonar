import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { workspaceRoot } from "./paths.ts";

export const Config = z.looseObject({
  research: z
    .looseObject({
      maxSearchesPerLead: z.number().int().min(0).default(3),
      provider: z.enum(["native", "tavily"]).default("native"),
      minRelevance: z.number().min(0).max(1).default(0.6),
    })
    .prefault({}),
});
export type Config = z.infer<typeof Config>;

/** Reads workspace/config.json. A missing file yields all defaults; unknown keys are kept. */
export function readConfig(workspaceDir?: string): Config {
  const file = join(workspaceRoot(workspaceDir), "config.json");
  if (!existsSync(file)) return Config.parse({});
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${file}: invalid JSON: ${reason}`, { cause: error });
  }
  return Config.parse(raw);
}

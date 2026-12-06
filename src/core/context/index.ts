export const layer = "context" as const;

export * from "./schemas.ts";
export { workspaceRoot, leadsDir, leadDir } from "./paths.ts";
export { appendEvent, readHistory, historyPath } from "./history.ts";
export {
  slugify,
  writeLead,
  readLead,
  listLeads,
  dueLeads,
  serializeFrontmatter,
  parseFrontmatter,
} from "./leads.ts";
export { normalizeUrl, contentHash, seen } from "./dedup.ts";
export type { SeenResult } from "./dedup.ts";
export { DNA_SECTIONS, checkDna } from "./dna.ts";
export type { DnaSection } from "./dna.ts";
export { Config, readConfig } from "./config.ts";
export { writeConfig, missingSetup } from "./config.ts";

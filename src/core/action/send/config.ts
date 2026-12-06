import { z } from "zod";
import { readConfig } from "../../context/index.ts";

export const SendingConfig = z.object({
  mode: z.enum(["playwright", "claude-in-chrome", "coexistence"]).default("playwright"),
  dailyLimit: z.number().int().min(0).default(30),
  minIntervalSeconds: z.number().min(0).default(45),
  maxIntervalSeconds: z.number().min(0).default(120),
});
export type SendingConfig = z.infer<typeof SendingConfig>;

/**
 * Reads the `sending` block of workspace/config.json with its own defaults, so it works
 * whether or not the shared Config schema declares the key.
 */
export function readSendingConfig(workspaceDir?: string): SendingConfig {
  const raw = readConfig(workspaceDir) as Record<string, unknown>;
  return SendingConfig.parse(raw.sending ?? {});
}

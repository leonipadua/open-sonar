import { readConfig } from "../../context/index.ts";
import type { Config } from "../../context/index.ts";

export type SendingConfig = Config["sending"];

/**
 * The `sending` block of workspace/config.json (schema and defaults live in the shared Config).
 * `mode` is null until the user picks one in sonar-setup.
 */
export function readSendingConfig(workspaceDir?: string): SendingConfig {
  return readConfig(workspaceDir).sending;
}

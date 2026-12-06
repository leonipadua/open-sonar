import { readConfig, writeConfig } from "../../src/core/context/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar config <subcommand>",
  "",
  "  get [path]            Print the config (or one dot path, e.g. sending.mode) as JSON",
  "  set <path> <value>    Set a value; JSON when valid (30, [2,5], null), else a string",
].join("\n");

/** Parses a CLI value as JSON when valid, otherwise keeps it as a string. */
export function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** Reads a dot path from the config; undefined when absent. */
export function configGet(path?: string, workspaceDir?: string): unknown {
  let value: unknown = readConfig(workspaceDir);
  if (!path) return value;
  for (const key of path.split(".")) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** Sets one dot path through the schema-validated writer. Throws when the value is invalid. */
export function configSet(path: string, raw: string, workspaceDir?: string): unknown {
  const keys = path.split(".").filter(Boolean);
  if (keys.length === 0) throw new Error("Empty config path");
  const value = parseValue(raw);
  const partial = keys.reduceRight<unknown>((acc, key) => ({ [key]: acc }), value);
  writeConfig(partial as Record<string, unknown>, workspaceDir);
  return configGet(path, workspaceDir);
}

function run(args: string[]): number {
  const [sub, path, value] = args;
  try {
    if (sub === "get") {
      console.log(JSON.stringify(configGet(path), null, 2));
      return 0;
    }
    if (sub === "set" && path !== undefined && value !== undefined) {
      console.log(JSON.stringify(configSet(path, value), null, 2));
      return 0;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
  console.error(USAGE);
  return 1;
}

export const config: Command = {
  summary: "Read or change workspace/config.json (get [path], set <path> <value>)",
  run,
};

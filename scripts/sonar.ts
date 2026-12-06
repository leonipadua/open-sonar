#!/usr/bin/env node
// Thin CLI that the skills (and humans) call. Runs on Node's native TypeScript support (>= 22.18).
// Each command delegates to src/core; reasoning never lives here.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { batch } from "./commands/batch.ts";
import { cadence } from "./commands/cadence.ts";
import { config } from "./commands/config.ts";
import { doctor } from "./commands/doctor.ts";
import { runLinkSkills } from "./commands/link-skills.ts";
import { followup } from "./commands/followup.ts";
import { normalize } from "./commands/normalize.ts";
import { research } from "./commands/research.ts";
import { schedule } from "./commands/schedule.ts";
import { send } from "./commands/send.ts";
import { state } from "./commands/state.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function version(): string {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
  return pkg.version;
}

const commands: Record<string, Command> = {
  help: {
    summary: "Show this help",
    run: () => {
      console.log(help());
      return 0;
    },
  },
  version: {
    summary: "Print the Open Sonar version",
    run: () => {
      console.log(version());
      return 0;
    },
  },
  "link-skills": {
    summary: "Link skills/ into .claude/skills and .agents/skills (copies if links fail)",
    run: () => runLinkSkills(root),
  },
  state,
  config,
  doctor,
  normalize,
  research,
  followup,
  batch,
  cadence,
  schedule,
  send,
};

export function help(): string {
  const width = Math.max(...Object.keys(commands).map((name) => name.length));
  const lines = Object.entries(commands).map(
    ([name, cmd]) => `  ${name.padEnd(width)}  ${cmd.summary}`,
  );
  return [
    `Open Sonar ${version()}`,
    "",
    "Usage: npm run sonar -- <command> [options]",
    "",
    "Commands:",
    ...lines,
  ].join("\n");
}

export async function main(argv: string[]): Promise<number> {
  const [name = "help", ...rest] = argv;
  const normalized =
    name === "--help" || name === "-h"
      ? "help"
      : name === "--version" || name === "-v"
        ? "version"
        : name;
  const command = commands[normalized];
  if (!command) {
    console.error(`Unknown command: ${name}\n`);
    console.error(help());
    return 1;
  }
  return command.run(rest);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}

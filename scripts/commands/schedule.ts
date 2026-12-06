import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  installSchedule,
  parseTime,
  removeSchedule,
  scheduleStatus,
} from "../../src/core/action/schedule.ts";
import type { Agent } from "../../src/core/action/schedule.ts";
import { readConfig } from "../../src/core/context/config.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar schedule <subcommand>",
  "",
  "  install [--time 09:00] [--agent claude|codex]   Create the daily task in the OS scheduler",
  "  remove                                          Remove the daily task",
  "  status                                          Show whether the daily task is installed",
].join("\n");

const repoDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function pickAgent(args: string[]): Agent {
  const agent = flag(args, "--agent") ?? readConfig().agent;
  if (agent === "claude" || agent === "codex") return agent;
  throw new Error(
    `Agent "${agent}" has no headless mode here. Use --agent claude or --agent codex.`,
  );
}

async function install(args: string[]): Promise<number> {
  const time = parseTime(flag(args, "--time") ?? "09:00").text;
  const agent = pickAgent(args);
  const result = await installSchedule({ repoDir, agent, time });
  console.log(`Installed the daily task (${result.platform}) at ${time}, agent: ${agent}.`);
  console.log(`Wrapper: ${result.wrapper}`);
  console.log(`Logs: ${result.logDir}`);
  for (const step of result.steps) console.log(`  ${step}`);
  console.log(
    "\nThe scheduled run only generates the batch for your approval. It never sends a message.",
  );
  return 0;
}

async function run(args: string[]): Promise<number> {
  switch (args[0]) {
    case "install":
      return install(args.slice(1));
    case "remove": {
      const steps = await removeSchedule({ repoDir });
      console.log(steps.length ? steps.join("\n") : "Nothing to remove.");
      return 0;
    }
    case "status": {
      const status = await scheduleStatus({ repoDir });
      console.log(status.installed ? `Installed.\n${status.detail}` : "Not installed.");
      return 0;
    }
  }
  console.error(USAGE);
  return 1;
}

export const schedule: Command = {
  summary: "Daily scheduled run in the OS (install, remove, status)",
  run: async (args) => {
    try {
      return await run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

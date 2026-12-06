import {
  readCadence,
  recomputeAll,
  recomputeLead,
  setFollowup,
} from "../../src/core/context/cadence.ts";
import type { RecomputeResult } from "../../src/core/context/cadence.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar cadence <subcommand> [--json]",
  "",
  "  recompute [<slug>|--all]       Recompute next_followup_at from the history and the cadence",
  "  set <slug> <YYYY-MM-DD|none>   Manual override of next_followup_at",
  "  show                           Print the effective cadence from workspace/config.json",
].join("\n");

function resultLine(result: RecomputeResult): string {
  const change = result.changed
    ? `${result.old ?? "none"} -> ${result.new ?? "none"}`
    : "unchanged";
  return `${result.slug}  ${result.new ?? "no follow-up"}  (${change})`;
}

function run(args: string[]): number {
  const json = args.includes("--json");
  const all = args.includes("--all");
  const positional = args.filter((arg) => !arg.startsWith("--"));
  const [sub, slug, value] = positional;
  const print = (data: unknown, text: string) => console.log(json ? JSON.stringify(data) : text);

  switch (sub) {
    case "recompute": {
      if (!all && !slug) break;
      const cadence = readCadence();
      const results = all ? recomputeAll(cadence) : [recomputeLead(slug, cadence)];
      print(results, results.map(resultLine).join("\n") || "No leads.");
      return 0;
    }
    case "set": {
      if (!slug || !value) break;
      const lead = setFollowup(slug, value === "none" ? null : value);
      print(lead, `${slug}: next_followup_at = ${lead.next_followup_at ?? "none"}`);
      return 0;
    }
    case "show": {
      const cadence = readCadence();
      const steps = cadence.steps.map((days) => `D+${days}`).join(", ");
      print(cadence, `Follow-ups: ${steps}, then every ${cadence.thenEveryDays} days.`);
      return 0;
    }
  }
  console.error(USAGE);
  return 1;
}

export const cadence: Command = {
  summary: "Follow-up cadence (recompute, set, show)",
  run: (args) => {
    try {
      return run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

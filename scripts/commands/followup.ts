import { readFileSync } from "node:fs";
import { readHistory, readLead } from "../../src/core/context/index.ts";
import { recordDraft, SPIN_ORDER, suggestStage } from "../../src/core/intelligence/index.ts";
import type { SpinStageName } from "../../src/core/intelligence/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar followup <subcommand>",
  "",
  "  stage <slug> [--json]",
  "      Suggest the SPIN stage for the next message, plus the fresh findings.",
  "  draft <slug> --message-file <path> --spin-stage <stage> --rationale <text>",
  "      [--source-url <u>] [--batch <YYYY-MM-DD>] [--json]",
  "      Record a drafted message. Nothing is sent.",
  "      Exit 0 recorded, 3 source already sent, 5 lead opted out, 1 invalid.",
  `  Stages: ${SPIN_ORDER.join(", ")}`,
].join("\n");

const VALUE_FLAGS = ["--message-file", "--spin-stage", "--rationale", "--source-url", "--batch"];

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function positionals(args: string[]): string[] {
  return args.filter((arg, i) => !arg.startsWith("--") && !VALUE_FLAGS.includes(args[i - 1] ?? ""));
}

function stage(args: string[], json: boolean): number {
  const [, slug] = positionals(args);
  if (!slug) {
    console.error(USAGE);
    return 1;
  }
  const suggestion = suggestStage(readHistory(slug), readLead(slug));
  if (json) {
    console.log(JSON.stringify(suggestion));
    return 0;
  }
  console.log(`${suggestion.stage}: ${suggestion.reason}`);
  if (suggestion.changeAngle) console.log("Change the angle: the last messages got no reply.");
  for (const finding of suggestion.lastFindings) {
    console.log(`- ${finding.title} (${finding.url}, relevance ${finding.relevance})`);
  }
  return 0;
}

function isSpinStage(value: string | undefined): value is SpinStageName {
  return SPIN_ORDER.some((name) => name === value);
}

function draft(args: string[], json: boolean): number {
  const [, slug] = positionals(args);
  const file = flag(args, "--message-file");
  const spinStage = flag(args, "--spin-stage");
  const rationale = flag(args, "--rationale");
  const batch = flag(args, "--batch");
  if (!slug || !file || !rationale || !isSpinStage(spinStage)) {
    console.error(USAGE);
    return 1;
  }
  if (batch !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(batch)) {
    console.error("--batch must be YYYY-MM-DD.");
    return 1;
  }
  const result = recordDraft(
    slug,
    {
      message: readFileSync(file, "utf8"),
      source_url: flag(args, "--source-url"),
      spin_stage: spinStage,
      rationale,
    },
    batch,
  );
  if (json) {
    console.log(JSON.stringify(result));
  } else if (result.status === "invalid") {
    console.error(["invalid draft:", ...(result.problems ?? []).map((p) => `- ${p}`)].join("\n"));
  } else {
    console.log(`${result.status}: ${slug}`);
  }
  switch (result.status) {
    case "recorded":
      return 0;
    case "already-sent":
      return 3;
    case "opted-out":
      return 5;
    default:
      return 1;
  }
}

function run(args: string[]): number {
  const json = args.includes("--json");
  switch (args[0]) {
    case "stage":
      return stage(args, json);
    case "draft":
      return draft(args, json);
  }
  console.error(USAGE);
  return 1;
}

export const followup: Command = {
  summary: "Pick the SPIN stage and record drafted follow-ups (stage, draft)",
  run: (args) => {
    try {
      return run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

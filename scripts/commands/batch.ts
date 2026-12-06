import { readFileSync } from "node:fs";
import {
  collectBatch,
  decide,
  listBatches,
  renderBatchMarkdown,
  writeBatch,
} from "../../src/core/action/batch.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar batch <subcommand>",
  "",
  "  build [--date YYYY-MM-DD] [--json]   Regenerate the batch files from the history",
  "  show [--date YYYY-MM-DD] [--json]    Print the batch (markdown, or the view as JSON)",
  "  list                                 Dates that have a batch, newest first",
  "  decide <slug> --approve|--reject [--date YYYY-MM-DD]",
  "      [--message-file <path>] [--reason <text>]",
  "      Record the human decision. Nothing is sent.",
  "  Default date: today (local).",
].join("\n");

const VALUE_FLAGS = ["--date", "--message-file", "--reason"];

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function positionals(args: string[]): string[] {
  return args.filter((arg, i) => !arg.startsWith("--") && !VALUE_FLAGS.includes(args[i - 1] ?? ""));
}

function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function run(args: string[]): number {
  const json = args.includes("--json");
  const date = flag(args, "--date") ?? today();
  const [sub, slug] = positionals(args);
  switch (sub) {
    case "build": {
      const result = writeBatch(date);
      if (json) {
        console.log(JSON.stringify(result.view));
      } else {
        console.log(`Batch ${date}: ${JSON.stringify(result.counts)}`);
        console.log(result.markdownPath);
        console.log(result.jsonPath);
      }
      return 0;
    }
    case "show": {
      const view = collectBatch(date);
      console.log(json ? JSON.stringify(view) : renderBatchMarkdown(view));
      return 0;
    }
    case "list": {
      const dates = listBatches();
      console.log(json ? JSON.stringify(dates) : dates.join("\n") || "No batches.");
      return 0;
    }
    case "decide": {
      const approve = args.includes("--approve");
      const reject = args.includes("--reject");
      if (!slug || approve === reject) break;
      const file = flag(args, "--message-file");
      const result = decide(slug, date, approve ? "approve" : "reject", {
        message: file ? readFileSync(file, "utf8") : undefined,
        reason: flag(args, "--reason"),
      });
      if (json) console.log(JSON.stringify(result.view));
      else console.log(`${approve ? "approved" : "rejected"}: ${slug} (${date})`);
      return 0;
    }
  }
  console.error(USAGE);
  return 1;
}

export const batch: Command = {
  summary: "Build and review the follow-up batch (build, show, list, decide)",
  run: (args) => {
    try {
      return run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig, seen } from "../../src/core/context/index.ts";
import { recordFinding, tavilySearch } from "../../src/core/intelligence/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar research <subcommand>",
  "",
  '  search "<query>" [--max N] [--tavily] [--json]',
  "      Search with Tavily (needs TAVILY_API_KEY and provider tavily in config, or --tavily).",
  "  add <slug> --url <u> --title <t> --summary <s> --relevance <0-1>",
  "      [--published-at <date>] [--content-file <path>] [--json]",
  "      Record a finding. Exit 0 recorded, 3 already sent, 4 duplicate.",
  "  check <slug> --url <u> [--content-file <path>]",
  "      Print whether the URL/content was already researched or sent.",
].join("\n");

const VALUE_FLAGS = [
  "--max",
  "--url",
  "--title",
  "--summary",
  "--relevance",
  "--published-at",
  "--content-file",
];

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function positionals(args: string[]): string[] {
  return args.filter((arg, i) => !arg.startsWith("--") && !VALUE_FLAGS.includes(args[i - 1] ?? ""));
}

function loadEnv(): void {
  const envFile = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".env");
  if (!existsSync(envFile)) return;
  try {
    process.loadEnvFile(envFile);
  } catch {
    // An unreadable .env is not fatal: the native search path needs no key.
  }
}

function readContent(path: string | undefined): string | undefined {
  return path === undefined ? undefined : readFileSync(path, "utf8");
}

async function search(args: string[], json: boolean): Promise<number> {
  const [query] = positionals(args.slice(1));
  if (!query) {
    console.error(USAGE);
    return 1;
  }
  const apiKey = process.env.TAVILY_API_KEY;
  const wanted = args.includes("--tavily") || readConfig().research.provider === "tavily";
  if (!apiKey || !wanted) {
    console.error("Tavily not configured — use your agent's native web search");
    return 2;
  }
  const max = Number(flag(args, "--max") ?? 5);
  if (!Number.isInteger(max) || max < 1) {
    console.error("--max must be a positive integer.");
    return 1;
  }
  const results = await tavilySearch(query, { maxResults: max, apiKey });
  if (json) {
    console.log(JSON.stringify(results));
  } else {
    console.log(
      results
        .map((r) => [r.title, r.url, r.published_date, r.content].filter(Boolean).join("\n"))
        .join("\n\n") || "No results.",
    );
  }
  return 0;
}

function add(args: string[], json: boolean): number {
  const [, slug] = positionals(args);
  const url = flag(args, "--url");
  const title = flag(args, "--title");
  const summary = flag(args, "--summary");
  const relevance = Number(flag(args, "--relevance"));
  if (!slug || !url || !title || !summary || Number.isNaN(relevance)) {
    console.error(USAGE);
    return 1;
  }
  const { status } = recordFinding(slug, {
    url,
    title,
    summary,
    relevance,
    published_at: flag(args, "--published-at"),
    content: readContent(flag(args, "--content-file")),
  });
  console.log(json ? JSON.stringify({ status }) : `${status}: ${url}`);
  return status === "recorded" ? 0 : status === "already-sent" ? 3 : 4;
}

function check(args: string[]): number {
  const [, slug] = positionals(args);
  const url = flag(args, "--url");
  if (!slug || !url) {
    console.error(USAGE);
    return 1;
  }
  const result = seen(slug, { url, content: readContent(flag(args, "--content-file")) });
  console.log(JSON.stringify(result));
  return 0;
}

async function run(args: string[]): Promise<number> {
  loadEnv();
  const json = args.includes("--json");
  switch (args[0]) {
    case "search":
      return search(args, json);
    case "add":
      return add(args, json);
    case "check":
      return check(args);
  }
  console.error(USAGE);
  return 1;
}

export const research: Command = {
  summary: "Search for lead news and record findings (search, add, check)",
  run: async (args) => {
    try {
      return await run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

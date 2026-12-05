import {
  appendEvent,
  dueLeads,
  listLeads,
  readHistory,
  readLead,
  seen,
} from "../../src/core/context/index.ts";
import type { HistoryEvent, Lead } from "../../src/core/context/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar state <subcommand> [--json]",
  "",
  "  list                          List all leads",
  "  due                           Leads with a follow-up due and no opt-out",
  "  show <slug>                   Profile and timeline of a lead",
  "  append <slug> <json>          Validate and append an event to history.jsonl",
  "  seen <slug> --url <u>         Was this URL researched or sent?",
  "  seen <slug> --content <text>  Was this content researched or sent?",
].join("\n");

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function leadLine(lead: Lead): string {
  const parts = [lead.slug, lead.name, lead.company, lead.stage, lead.next_followup_at];
  return parts.filter(Boolean).join("  ");
}

function eventLine(event: HistoryEvent): string {
  const { at, type, ...rest } = event;
  return `${at}  ${type}  ${JSON.stringify(rest)}`;
}

function run(args: string[]): number {
  const json = args.includes("--json");
  const positional = args.filter((arg, i) => {
    if (arg === "--json") return false;
    const prev = args[i - 1];
    return prev !== "--url" && prev !== "--content" && !arg.startsWith("--");
  });
  const [sub, slug, payload] = positional;
  const print = (data: unknown, text: string) => console.log(json ? JSON.stringify(data) : text);

  switch (sub) {
    case "list": {
      const leads = listLeads();
      print(leads, leads.map(leadLine).join("\n") || "No leads.");
      return 0;
    }
    case "due": {
      const leads = dueLeads();
      print(leads, leads.map(leadLine).join("\n") || "No follow-ups due.");
      return 0;
    }
    case "show": {
      if (!slug) break;
      const lead = readLead(slug);
      const history = readHistory(slug);
      print(
        { lead, history },
        [
          ...Object.entries(lead).map(([key, value]) => `${key}: ${value}`),
          "",
          "Timeline:",
          ...(history.length ? history.map(eventLine) : ["(empty)"]),
        ].join("\n"),
      );
      return 0;
    }
    case "append": {
      if (!slug || payload === undefined) break;
      let data: unknown;
      try {
        data = JSON.parse(payload);
      } catch {
        console.error("Invalid JSON payload.");
        return 1;
      }
      const event = appendEvent(slug, data);
      print(event, `Appended ${event.type} to ${slug}.`);
      return 0;
    }
    case "seen": {
      if (!slug) break;
      const url = flag(args, "--url");
      const content = flag(args, "--content");
      if (url === undefined && content === undefined) break;
      const result = seen(slug, { url, content });
      print(result, `researched: ${result.researched}\nsent: ${result.sent}`);
      return 0;
    }
  }
  console.error(USAGE);
  return 1;
}

export const state: Command = {
  summary: "Read and write lead state (list, due, show, append, seen)",
  run: (args) => {
    try {
      return run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

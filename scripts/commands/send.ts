import { createInterface } from "node:readline/promises";
import { appendEvent, readHistory, readLead } from "../../src/core/context/index.ts";
import {
  CloudApiSender,
  PlaywrightSender,
  lastInboundAt,
  pendingApproval,
  planFor,
  readCoexistenceConfig,
  readSendingConfig,
  remainingToday,
  runSend,
  sendQueue,
  sourceUrlFor,
  windowState,
} from "../../src/core/action/send/index.ts";
import type { QueueItem, Sender } from "../../src/core/action/send/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

const USAGE = [
  "Usage: sonar send <subcommand>",
  "",
  "  queue [--json]",
  "      Approved messages not yet sent (the only ones that can ever be sent).",
  "  run [--dry-run] [--limit N] [--yes]",
  "      Send the queue through WhatsApp Web (Playwright). Asks for typed confirmation",
  "      unless --yes. Honors the daily limit and waits a random interval between messages.",
  "  login",
  "      Open WhatsApp Web with the saved profile to scan the QR code once.",
  "  mark-sent <slug> --channel claude-in-chrome [--batch <b>]",
  "      Record that the approved message was sent by the agent through the browser.",
].join("\n");

const VALUE_FLAGS = ["--limit", "--channel", "--batch"];

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function positionals(args: string[]): string[] {
  return args.filter((arg, i) => !arg.startsWith("--") && !VALUE_FLAGS.includes(args[i - 1] ?? ""));
}

function preview(message: string): string {
  const line = message.replace(/\s+/g, " ").trim();
  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
}

function itemLine(item: QueueItem & { willSend?: string }): string {
  const who = `${item.slug}  ${item.name}  ${item.phone}  [${item.batch}]`;
  const line = `${who}  ${preview(item.message)}`;
  return item.willSend ? `${line}  => ${item.willSend}` : line;
}

/** Coexistence only: is the lead inside the 24h window, and what will actually be sent. */
function withWindow(items: QueueItem[]) {
  const { templateName } = readCoexistenceConfig();
  const now = new Date();
  return items.map((item) => {
    const window = windowState(lastInboundAt(readHistory(item.slug)), now);
    return { ...item, window, willSend: planFor(window, templateName) };
  });
}

function queueCommand(json: boolean): number {
  const config = readSendingConfig();
  const items = sendQueue();
  if (json) {
    const remaining = remainingToday(config.dailyLimit);
    const listed = config.mode === "coexistence" ? withWindow(items) : items;
    console.log(JSON.stringify({ ...config, remainingToday: remaining, items: listed }));
  } else {
    console.log(items.map(itemLine).join("\n") || "Nothing approved is waiting to be sent.");
  }
  return 0;
}

async function typedConfirmation(items: QueueItem[]): Promise<boolean> {
  console.log(`About to send ${items.length} message(s) through WhatsApp Web:\n`);
  console.log(items.map(itemLine).join("\n"));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question('\nType "enviar" to send these messages: ');
    return answer.trim().toLowerCase() === "enviar";
  } finally {
    rl.close();
  }
}

/** Scheduled runs (SONAR_SCHEDULED=1) only build the batch; they must never send. */
export function blockedBySchedule(env: Record<string, string | undefined> = process.env): boolean {
  return env.SONAR_SCHEDULED === "1";
}

async function runCommand(args: string[]): Promise<number> {
  if (blockedBySchedule() && !args.includes("--dry-run")) {
    console.error("Scheduled run (SONAR_SCHEDULED=1): sending is disabled.");
    return 1;
  }
  const config = readSendingConfig();
  if (config.mode === null) {
    console.error("No sending mode chosen yet. Run the sonar-setup skill to pick one.");
    return 1;
  }
  if (config.mode === "claude-in-chrome") {
    console.error("Sending mode is claude-in-chrome: use the sonar-send skill (agent sends).");
    return 1;
  }
  const yes = args.includes("--yes");
  const dryRun = args.includes("--dry-run");
  if (!yes && !dryRun && !process.stdin.isTTY) {
    console.error("No terminal to confirm in. Pass --yes only after explicit user approval.");
    return 1;
  }
  const rawLimit = flag(args, "--limit");
  const limit = rawLimit === undefined ? undefined : Number(rawLimit);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    console.error("--limit must be a positive integer.");
    return 1;
  }

  let sender: Sender;
  if (config.mode === "coexistence") {
    try {
      process.loadEnvFile();
    } catch {
      // No .env file: the variables may already be in the environment.
    }
    sender = CloudApiSender.fromWorkspace();
  } else {
    sender = new PlaywrightSender();
  }

  const summary = await runSend({
    sender,
    dryRun,
    limit,
    confirm: yes ? () => Promise.resolve(true) : typedConfirmation,
    log: (line) => console.log(line),
  });

  if (summary.dryRun) {
    console.log(summary.planned.map(itemLine).join("\n") || "Nothing to send.");
    console.log(
      `Dry run: ${summary.planned.length} of ${summary.queued} queued would be sent ` +
        `(${summary.remainingToday} left today). Nothing was sent.`,
    );
    return 0;
  }
  if (summary.planned.length === 0) {
    const why = summary.queued === 0 ? "nothing is approved" : "the daily limit is reached";
    console.log(`Nothing sent: ${why}.`);
    return 0;
  }
  if (summary.aborted) {
    console.log("Not confirmed. Nothing was sent.");
    return 2;
  }
  console.log(`Sent ${summary.sent.length} of ${summary.planned.length}.`);
  if (summary.failed) {
    console.error(`Stopped at ${summary.failed.slug}: ${summary.failed.error}`);
    return 1;
  }
  return 0;
}

async function loginCommand(): Promise<number> {
  const sender = new PlaywrightSender();
  await sender.open();
  console.log("Scan the QR code in the browser window (WhatsApp > Linked devices).");
  try {
    const ok = await sender.waitUntilLoggedIn();
    console.log(ok ? "Logged in. Session saved in workspace/." : "Window closed before login.");
    return ok ? 0 : 1;
  } finally {
    await sender.close();
  }
}

function markSentCommand(args: string[]): number {
  if (blockedBySchedule()) {
    console.error("Scheduled run (SONAR_SCHEDULED=1): sending is disabled.");
    return 1;
  }
  const [, slug] = positionals(args);
  const channel = flag(args, "--channel");
  if (!slug || channel !== "claude-in-chrome") {
    console.error("Usage: sonar send mark-sent <slug> --channel claude-in-chrome [--batch <b>]");
    return 1;
  }
  readLead(slug);
  const events = readHistory(slug);
  if (events.some((event) => event.type === "opted_out")) {
    console.error(`${slug} opted out. Nothing to record.`);
    return 1;
  }
  const approved = pendingApproval(events);
  if (!approved) {
    console.error(`${slug} has no approved message waiting to be sent.`);
    return 1;
  }
  const batch = flag(args, "--batch");
  if (batch !== undefined && batch !== approved.batch) {
    console.error(`${slug} was approved in batch ${approved.batch}, not ${batch}.`);
    return 1;
  }
  appendEvent(slug, {
    type: "sent",
    at: new Date().toISOString(),
    channel,
    message: approved.message,
    source_url: sourceUrlFor(events, approved.batch, approved.message),
  });
  console.log(`Recorded sent for ${slug} (${channel}).`);
  return 0;
}

async function run(args: string[]): Promise<number> {
  switch (args[0]) {
    case "queue":
      return queueCommand(args.includes("--json"));
    case "run":
      return runCommand(args.slice(1));
    case "login":
      return loginCommand();
    case "mark-sent":
      return markSentCommand(args);
  }
  console.error(USAGE);
  return 1;
}

export const send: Command = {
  summary:
    "Send approved messages through WhatsApp Web or the Cloud API (queue, run, login, mark-sent)",
  run: async (args) => {
    try {
      return await run(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
  },
};

import { appendEvent, readHistory } from "../../context/index.ts";
import { readSendingConfig } from "./config.ts";
import { randomDelayMs } from "./pacing.ts";
import { pendingApproval, remainingToday, sendQueue, sourceUrlFor } from "./queue.ts";
import type { QueueItem } from "./queue.ts";
import { lastInboundAt } from "./window.ts";
import type { Sender } from "./whatsapp-web.ts";

export type RunOptions = {
  sender: Sender;
  dryRun?: boolean;
  /** Extra cap on top of the daily limit. */
  limit?: number;
  /** Must resolve to true, or nothing is sent. Receives exactly the items that would be sent. */
  confirm: (items: QueueItem[]) => Promise<boolean>;
  workspaceDir?: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  rng?: () => number;
  log?: (line: string) => void;
};

export type RunSummary = {
  queued: number;
  planned: QueueItem[];
  sent: string[];
  failed?: { slug: string; error: string };
  /** The confirmation was refused, so nothing was sent. */
  aborted: boolean;
  dryRun: boolean;
  /** How many more messages the daily limit allowed before this run. */
  remainingToday: number;
};

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runSend(options: RunOptions): Promise<RunSummary> {
  const { sender, workspaceDir } = options;
  const sleep = options.sleep ?? realSleep;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => undefined);
  const config = readSendingConfig(workspaceDir);

  const queue = sendQueue(workspaceDir);
  const remaining = remainingToday(config.dailyLimit, workspaceDir, now());
  const cap = Math.min(options.limit ?? Infinity, remaining);
  const planned = queue.slice(0, cap);
  const summary: RunSummary = {
    queued: queue.length,
    planned,
    sent: [],
    aborted: false,
    dryRun: options.dryRun === true,
    remainingToday: remaining,
  };

  if (summary.dryRun || planned.length === 0) return summary;
  if (!(await options.confirm(planned))) {
    summary.aborted = true;
    return summary;
  }

  const channel = sender.channel ?? "whatsapp-web";
  await sender.open();
  try {
    for (const [index, item] of planned.entries()) {
      // Re-check right before sending: the history is the source of truth, not the snapshot.
      const before = readHistory(item.slug, workspaceDir);
      const current = pendingApproval(before);
      if (current?.message !== item.message) continue;
      try {
        await sender.send(item.phone, item.message, {
          lastInboundAt: lastInboundAt(before),
          name: item.name,
        });
      } catch (error) {
        const message = describeError(error);
        appendEvent(
          item.slug,
          {
            type: "send_failed",
            at: now().toISOString(),
            channel,
            error: message,
            batch: item.batch,
          },
          workspaceDir,
        );
        summary.failed = { slug: item.slug, error: message };
        log(`Failed for ${item.slug}: ${message}. Stopping the run.`);
        break;
      }
      const history = readHistory(item.slug, workspaceDir);
      appendEvent(
        item.slug,
        {
          type: "sent",
          at: now().toISOString(),
          channel,
          message: item.message,
          source_url: sourceUrlFor(history, item.batch, item.message),
        },
        workspaceDir,
      );
      summary.sent.push(item.slug);
      log(`Sent to ${item.slug} (${summary.sent.length}/${planned.length})`);
      if (index < planned.length - 1) {
        const { minIntervalSeconds: min, maxIntervalSeconds: max } = config;
        await sleep(randomDelayMs(min, max, options.rng));
      }
    }
  } finally {
    await sender.close();
  }
  return summary;
}

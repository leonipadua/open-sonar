import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { appendEvent, Batch, listLeads, readHistory, workspaceRoot } from "../context/index.ts";
import type { HistoryEvent, Lead } from "../context/index.ts";

export type BatchItemStatus = "pending" | "approved" | "rejected" | "sent" | "skipped";

export type BatchItem = {
  slug: string;
  name: string;
  company?: string;
  phone?: string;
  message: string;
  source_url?: string;
  spin_stage: string;
  rationale: string;
  status: BatchItemStatus;
};

export type BatchView = { date: string; items: BatchItem[] };

export type BatchCounts = Record<BatchItemStatus, number>;

export type WriteBatchResult = {
  markdownPath: string;
  jsonPath: string;
  counts: BatchCounts;
  view: BatchView;
};

type Drafted = Extract<HistoryEvent, { type: "drafted" }>;
type Approved = Extract<HistoryEvent, { type: "approved" }>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FILE_RE = /^batch_followups_(\d{4}-\d{2}-\d{2})\.md$/;

function assertDate(date: string): void {
  if (!DATE_RE.test(date)) throw new Error(`Invalid batch date: ${JSON.stringify(date)}`);
}

export function batchesDir(workspaceDir?: string): string {
  return join(workspaceRoot(workspaceDir), "batches");
}

function itemFor(lead: Lead, events: HistoryEvent[], date: string): BatchItem | undefined {
  let draftIndex = -1;
  events.forEach((event, index) => {
    if (event.type === "drafted" && event.batch === date) draftIndex = index;
  });
  if (draftIndex === -1) return undefined;
  const draft = events[draftIndex] as Drafted;
  const after = events.slice(draftIndex + 1);

  let approved: Approved | undefined;
  let decision: "approved" | "rejected" | undefined;
  for (const event of after) {
    if (event.type === "approved" && event.batch === date) {
      approved = event;
      decision = "approved";
    } else if (event.type === "rejected" && event.batch === date) {
      approved = undefined;
      decision = "rejected";
    }
  }
  const texts = [draft.message, approved?.message];
  const sent = after.some((event) => event.type === "sent" && texts.includes(event.message));
  const optedOut = events.some((event) => event.type === "opted_out");

  let status: BatchItemStatus = "pending";
  if (sent) status = "sent";
  else if (optedOut) status = "skipped";
  else if (decision) status = decision;

  return {
    slug: lead.slug,
    name: lead.name,
    company: lead.company,
    phone: lead.phone,
    message: approved ? approved.message : draft.message,
    source_url: draft.source_url,
    spin_stage: draft.spin_stage,
    rationale: draft.rationale,
    status,
  };
}

/** The batch of one date, derived from the history of every lead (history is the truth). */
export function collectBatch(date: string, workspaceDir?: string): BatchView {
  assertDate(date);
  const items: BatchItem[] = [];
  for (const lead of listLeads(workspaceDir)) {
    const item = itemFor(lead, readHistory(lead.slug, workspaceDir), date);
    if (item) items.push(item);
  }
  return { date, items };
}

export function countBatch(view: BatchView): BatchCounts {
  const counts: BatchCounts = { pending: 0, approved: 0, rejected: 0, sent: 0, skipped: 0 };
  for (const item of view.items) counts[item.status]++;
  return counts;
}

const STATUS_LABEL: Record<BatchItemStatus, string> = {
  pending: "pendente",
  approved: "aprovado",
  rejected: "rejeitado",
  sent: "enviado",
  skipped: "ignorado (opt-out)",
};

const STATUS_ORDER: BatchItemStatus[] = ["pending", "approved", "rejected", "sent", "skipped"];

function quote(text: string): string {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => (line === "" ? ">" : `> ${line}`))
    .join("\n");
}

export function renderBatchMarkdown(view: BatchView): string {
  const counts = countBatch(view);
  const present = STATUS_ORDER.filter((status) => counts[status] > 0);
  const parts = present.map((status) => `${counts[status]} ${STATUS_LABEL[status]}`);
  const summary =
    view.items.length === 0
      ? "Nenhum follow-up neste lote."
      : `${view.items.length} follow-up(s): ${parts.join(", ")}.`;

  const sections = view.items.map((item) => {
    const title = item.company ? `${item.name} (${item.company})` : item.name;
    return [
      `## ${title}`,
      "",
      `- **Status:** ${STATUS_LABEL[item.status]}`,
      `- **Etapa SPIN:** ${item.spin_stage}`,
      `- **Telefone:** ${item.phone ?? "não informado"}`,
      `- **Lead:** \`${item.slug}\``,
      "",
      "**Mensagem**",
      "",
      quote(item.message),
      "",
      `**Fonte:** ${item.source_url ?? "sem fonte externa — ângulo do DNA"}`,
      "",
      `**Justificativa SPIN:** ${item.rationale}`,
      "",
    ].join("\n");
  });

  return [
    `# Follow-ups — ${view.date}`,
    "",
    summary,
    "",
    ...sections,
    "---",
    "",
    "**Nada foi enviado.** Este arquivo é só uma visão do histórico, regenerada a cada mudança.",
    "",
    `Para aprovar ou rejeitar: abra a página de revisão \`open-sonar.localhost/lote/${view.date}\``,
    `ou rode \`npm run sonar -- batch decide <lead> --approve|--reject --date ${view.date}\`.`,
    "",
  ].join("\n");
}

/** Regenerates the .md and .json files of a batch from the history. */
export function writeBatch(date: string, workspaceDir?: string): WriteBatchResult {
  const view = collectBatch(date, workspaceDir);
  const dir = batchesDir(workspaceDir);
  mkdirSync(dir, { recursive: true });
  const markdownPath = join(dir, `batch_followups_${date}.md`);
  const jsonPath = join(dir, `batch_followups_${date}.json`);
  const kept = view.items.filter((item) => item.status !== "skipped");
  const json = Batch.parse({
    date,
    items: kept.map((item) => ({ slug: item.slug, status: item.status })),
  });
  writeFileSync(markdownPath, renderBatchMarkdown(view), "utf8");
  writeFileSync(jsonPath, `${JSON.stringify(json, null, 2)}\n`, "utf8");
  return { markdownPath, jsonPath, counts: countBatch(view), view };
}

export type DecideOptions = { message?: string; reason?: string };

/** Records the human decision for one lead of a batch, then regenerates the batch files. */
export function decide(
  slug: string,
  date: string,
  decision: "approve" | "reject",
  opts: DecideOptions = {},
  workspaceDir?: string,
): WriteBatchResult {
  const item = collectBatch(date, workspaceDir).items.find((entry) => entry.slug === slug);
  if (!item) throw new Error(`No draft for ${slug} in batch ${date}.`);
  if (item.status === "sent") throw new Error(`${slug} was already sent in batch ${date}.`);
  if (item.status === "skipped") throw new Error(`${slug} opted out; nothing to decide.`);
  const at = new Date().toISOString();
  if (decision === "approve") {
    const message = opts.message?.trim() || item.message;
    appendEvent(slug, { type: "approved", at, batch: date, message }, workspaceDir);
  } else {
    appendEvent(slug, { type: "rejected", at, batch: date, reason: opts.reason }, workspaceDir);
  }
  return writeBatch(date, workspaceDir);
}

export type ApproveAllResult = { approved: number; counts: BatchCounts };

/**
 * Approves every pending item of a batch with its current message. Sent, rejected and opted-out
 * items are untouched, and running it again approves nothing.
 */
export function approveAllPending(date: string, workspaceDir?: string): ApproveAllResult {
  const items = collectBatch(date, workspaceDir).items;
  const pending = items.filter((item) => item.status === "pending");
  for (const item of pending) {
    decide(item.slug, date, "approve", { message: item.message }, workspaceDir);
  }
  return { approved: pending.length, counts: countBatch(collectBatch(date, workspaceDir)) };
}

/** Dates that have a batch (drafted events or batch files), newest first. */
export function listBatches(workspaceDir?: string): string[] {
  const dates = new Set<string>();
  for (const lead of listLeads(workspaceDir)) {
    for (const event of readHistory(lead.slug, workspaceDir)) {
      if (event.type === "drafted" && DATE_RE.test(event.batch)) dates.add(event.batch);
    }
  }
  const dir = batchesDir(workspaceDir);
  if (existsSync(dir)) {
    for (const name of readdirSync(dir)) {
      const match = FILE_RE.exec(name);
      if (match) dates.add(match[1]);
    }
  }
  return [...dates].sort().reverse();
}

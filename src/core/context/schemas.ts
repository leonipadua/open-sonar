import { z } from "zod";

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "must be an ISO date",
});

export const SpinStage = z.enum(["situation", "problem", "implication", "need-payoff"]);

export const Lead = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug must be lowercase letters, digits, dashes"),
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().optional(),
  company: z.string().optional(),
  role: z.string().optional(),
  source: z.string().optional(),
  notes: z.string().optional(),
  stage: SpinStage.optional(),
  next_followup_at: isoDate.optional(),
  created_at: isoDate,
});
export type Lead = z.infer<typeof Lead>;

const at = z.iso.datetime({ offset: true });

export const HistoryEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("researched"),
    at,
    url: z.string().min(1),
    title: z.string(),
    published_at: isoDate.optional(),
    summary: z.string(),
    relevance: z.number().min(0).max(1),
    content_hash: z.string().min(1),
  }),
  z.object({
    type: z.literal("drafted"),
    at,
    message: z.string().min(1),
    source_url: z.string().optional(),
    spin_stage: SpinStage,
    rationale: z.string(),
    batch: z.string().min(1),
  }),
  z.object({
    type: z.literal("approved"),
    at,
    batch: z.string().min(1),
    message: z.string().min(1),
  }),
  z.object({
    type: z.literal("rejected"),
    at,
    batch: z.string().min(1),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("sent"),
    at,
    channel: z.enum(["whatsapp-web", "claude-in-chrome", "coexistence"]),
    message: z.string().min(1),
    source_url: z.string().optional(),
  }),
  z.object({
    type: z.literal("send_failed"),
    at,
    channel: z.enum(["whatsapp-web", "claude-in-chrome", "coexistence"]),
    error: z.string(),
    batch: z.string().optional(),
  }),
  z.object({ type: z.literal("replied"), at, summary: z.string() }),
  z.object({ type: z.literal("opted_out"), at, reason: z.string().optional() }),
]);
export type HistoryEvent = z.infer<typeof HistoryEvent>;

export const Batch = z.object({
  date: z.string().min(1),
  items: z.array(
    z.object({
      slug: z.string().min(1),
      status: z.enum(["pending", "approved", "rejected", "sent"]),
    }),
  ),
});
export type Batch = z.infer<typeof Batch>;

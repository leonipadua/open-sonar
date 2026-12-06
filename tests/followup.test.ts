import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendEvent, historyPath, readHistory } from "../src/core/context/index.ts";
import type { HistoryEvent, Lead } from "../src/core/context/index.ts";
import {
  MAX_MESSAGE_CHARS,
  recordDraft,
  suggestStage,
  validateDraft,
  type SpinStageName,
} from "../src/core/intelligence/index.ts";

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

const lead: Lead = { slug: "ana", name: "Ana", created_at: "2026-01-01T00:00:00.000Z" };

let tick = 0;
function at(): string {
  tick++;
  return new Date(Date.UTC(2026, 0, 1, 0, tick)).toISOString();
}

const researched = (url: string): HistoryEvent => ({
  type: "researched",
  at: at(),
  url,
  title: url,
  summary: "s",
  relevance: 0.9,
  content_hash: url,
});

const drafted = (message: string, spin_stage: SpinStageName): HistoryEvent => ({
  type: "drafted",
  at: at(),
  message,
  spin_stage,
  rationale: "r",
  batch: "2026-01-01",
});

const sent = (message: string): HistoryEvent => ({
  type: "sent",
  at: at(),
  channel: "whatsapp-web",
  message,
});

const replied = (): HistoryEvent => ({ type: "replied", at: at(), summary: "ok" });

const draft = { message: "Oi Ana, vi a novidade. Faz sentido?", spin_stage: "situation" } as const;

describe("suggestStage", () => {
  it("starts a fresh lead at its own stage or situation", () => {
    expect(suggestStage([], lead).stage).toBe("situation");
    expect(suggestStage([], { ...lead, stage: "problem" }).stage).toBe("problem");
    expect(suggestStage([], lead).changeAngle).toBe(false);
  });

  it("advances one stage after a reply, capped at need-payoff", () => {
    const history = [drafted("m1", "problem"), sent("m1"), replied()];
    expect(suggestStage(history, lead).stage).toBe("implication");
    const last = [drafted("m2", "need-payoff"), sent("m2"), replied()];
    expect(suggestStage(last, lead).stage).toBe("need-payoff");
  });

  it("keeps the stage after one unanswered message", () => {
    const history = [drafted("m1", "problem"), sent("m1")];
    const result = suggestStage(history, lead);
    expect(result.stage).toBe("problem");
    expect(result.changeAngle).toBe(false);
  });

  it("signals changeAngle after two sends at the same stage with no reply", () => {
    const history = [drafted("m1", "problem"), sent("m1"), drafted("m2", "problem"), sent("m2")];
    const result = suggestStage(history, lead);
    expect(result.stage).toBe("problem");
    expect(result.changeAngle).toBe(true);
  });

  it("does not count sends separated by a reply", () => {
    const history = [
      drafted("m1", "situation"),
      sent("m1"),
      replied(),
      drafted("m2", "problem"),
      sent("m2"),
    ];
    const result = suggestStage(history, lead);
    expect(result.stage).toBe("problem");
    expect(result.changeAngle).toBe(false);
  });

  it("lists only findings researched after the last sent, newest first", () => {
    const history = [
      researched("https://a.com"),
      drafted("m1", "situation"),
      sent("m1"),
      researched("https://b.com"),
      researched("https://c.com"),
    ];
    expect(suggestStage(history, lead).lastFindings.map((f) => f.url)).toEqual([
      "https://c.com",
      "https://b.com",
    ]);
  });
});

describe("validateDraft", () => {
  const ok = { ...draft, rationale: "Fresh news fits the situation stage." };

  it("accepts a good draft", () => {
    expect(validateDraft({ ...ok, source_url: "https://example.com/a" })).toEqual([]);
  });

  it("flags empty, too long, placeholder, empty rationale and bad URL", () => {
    expect(validateDraft({ ...ok, message: "  " })).toHaveLength(1);
    expect(validateDraft({ ...ok, message: "a".repeat(MAX_MESSAGE_CHARS + 1) })).toHaveLength(1);
    expect(validateDraft({ ...ok, message: "Oi {{nome}}" })).toHaveLength(1);
    expect(validateDraft({ ...ok, message: "Oi [nome]" })).toHaveLength(1);
    expect(validateDraft({ ...ok, rationale: " " })).toHaveLength(1);
    expect(validateDraft({ ...ok, source_url: "ftp://x.com" })).toHaveLength(1);
    expect(validateDraft({ ...ok, source_url: "not a url" })).toHaveLength(1);
  });
});

describe("recordDraft", () => {
  const ok = { ...draft, rationale: "Fresh news fits the situation stage." };

  it("records a drafted event with the batch", () => {
    const withSource = { ...ok, source_url: "https://example.com/a" };
    const result = recordDraft("ana", withSource, "2026-02-03", ws);
    expect(result.status).toBe("recorded");
    const [event] = readHistory("ana", ws);
    expect(event).toMatchObject({ type: "drafted", batch: "2026-02-03", spin_stage: "situation" });
  });

  it("defaults the batch to a YYYY-MM-DD date", () => {
    recordDraft("ana", ok, undefined, ws);
    const [event] = readHistory("ana", ws);
    expect(event?.type === "drafted" && event.batch).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("refuses when the lead opted out", () => {
    appendEvent("ana", { type: "opted_out", at: at() }, ws);
    expect(recordDraft("ana", ok, undefined, ws).status).toBe("opted-out");
    expect(readHistory("ana", ws)).toHaveLength(1);
  });

  it("refuses a source that was already sent", () => {
    const old = { ...sent("old"), source_url: "https://example.com/a?utm_source=x" };
    appendEvent("ana", old, ws);
    const withSource = { ...ok, source_url: "https://example.com/a" };
    const result = recordDraft("ana", withSource, undefined, ws);
    expect(result.status).toBe("already-sent");
    expect(readHistory("ana", ws)).toHaveLength(1);
  });

  it("refuses an invalid draft without writing", () => {
    const result = recordDraft("ana", { ...ok, message: "Oi {{nome}}" }, undefined, ws);
    expect(result.status).toBe("invalid");
    expect(result.problems?.length).toBeGreaterThan(0);
    expect(() => readFileSync(historyPath("ana", ws))).toThrow();
  });
});

import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendEvent,
  contentHash,
  dueLeads,
  listLeads,
  normalizeUrl,
  readHistory,
  readLead,
  seen,
  slugify,
  writeLead,
} from "../src/core/context/index.ts";

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

const at = "2026-01-10T12:00:00.000Z";
const lead = (slug: string, extra: Record<string, unknown> = {}) => ({
  slug,
  name: slug,
  created_at: at,
  ...extra,
});

describe("slugify", () => {
  it("strips accents and punctuation", () => {
    expect(slugify("  João da Conceição! ", ws)).toBe("joao-da-conceicao");
  });

  it("adds a numeric suffix on collision", () => {
    mkdirSync(join(ws, "leads", "maria-silva"), { recursive: true });
    expect(slugify("Maria Silva", ws)).toBe("maria-silva-2");
  });
});

describe("leads", () => {
  it("round-trips a lead through profile.md", () => {
    const input = lead("ana", {
      name: 'Ana "A": Souza',
      notes: "line: with colon",
      stage: "problem",
    });
    writeLead(input, ws);
    expect(readLead("ana", ws)).toEqual(input);
    expect(listLeads(ws).map((l) => l.slug)).toEqual(["ana"]);
  });

  it("rejects path traversal slugs", () => {
    expect(() => readLead("../x", ws)).toThrow();
  });

  it("dueLeads excludes future and opted-out leads", () => {
    writeLead(lead("due", { next_followup_at: "2026-02-01" }), ws);
    writeLead(lead("future", { next_followup_at: "2026-12-01" }), ws);
    writeLead(lead("optout", { next_followup_at: "2026-02-01" }), ws);
    writeLead(lead("none"), ws);
    appendEvent("optout", { type: "opted_out", at }, ws);
    const due = dueLeads(new Date("2026-03-01T00:00:00Z"), ws);
    expect(due.map((l) => l.slug)).toEqual(["due"]);
  });
});

describe("history", () => {
  it("appends and reads events in order", () => {
    writeLead(lead("ana"), ws);
    appendEvent("ana", { type: "replied", at, summary: "oi" }, ws);
    appendEvent("ana", { type: "rejected", at, batch: "2026-01-10" }, ws);
    expect(readHistory("ana", ws).map((e) => e.type)).toEqual(["replied", "rejected"]);
  });

  it("rejects invalid events without writing", () => {
    writeLead(lead("ana"), ws);
    const bad = { type: "sent", at, channel: "sms", message: "x" };
    expect(() => appendEvent("ana", bad, ws)).toThrow();
    expect(readHistory("ana", ws)).toEqual([]);
  });
});

describe("dedup", () => {
  const researched = {
    type: "researched",
    at,
    url: "https://www.Example.com/post/",
    title: "Post",
    summary: "s",
    relevance: 0.8,
    content_hash: contentHash("Hello   World"),
  };

  it("normalizes urls", () => {
    expect(normalizeUrl("https://WWW.Example.com/a/?utm_source=x&b=1&fbclid=z#top")).toBe(
      "https://example.com/a?b=1",
    );
  });

  it("researched only is not sent", () => {
    appendEvent("ana", researched, ws);
    expect(seen("ana", { url: "https://example.com/post?utm_medium=y" }, ws)).toEqual({
      researched: true,
      sent: false,
    });
  });

  it("matches content by normalized hash", () => {
    appendEvent("ana", researched, ws);
    expect(seen("ana", { content: "hello world" }, ws).researched).toBe(true);
    expect(seen("ana", { content: "other" }, ws).researched).toBe(false);
  });

  it("drafts never count as sent", () => {
    appendEvent(
      "ana",
      {
        type: "drafted",
        at,
        message: "oi",
        source_url: "https://example.com/post",
        spin_stage: "situation",
        rationale: "r",
        batch: "b1",
      },
      ws,
    );
    expect(seen("ana", { url: "https://example.com/post" }, ws)).toEqual({
      researched: false,
      sent: false,
    });
  });

  it("sent with a utm variant url counts as sent", () => {
    appendEvent(
      "ana",
      {
        type: "sent",
        at,
        channel: "whatsapp-web",
        message: "oi",
        source_url: "https://example.com/post?utm_source=zap",
      },
      ws,
    );
    expect(seen("ana", { url: "https://www.example.com/post/" }, ws).sent).toBe(true);
  });

  it("same article under another url counts as sent via its researched content hash", () => {
    appendEvent("ana", researched, ws);
    appendEvent(
      "ana",
      {
        type: "sent",
        at,
        channel: "whatsapp-web",
        message: "oi",
        source_url: "https://example.com/post",
      },
      ws,
    );
    const query = { url: "https://mirror.example.org/x", content: "hello world" };
    expect(seen("ana", query, ws)).toEqual({ researched: true, sent: true });
  });
});

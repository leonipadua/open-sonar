import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Cadence,
  nextFollowupAt,
  readCadence,
  recomputeAll,
  recomputeLead,
  setFollowup,
} from "../src/core/context/cadence.ts";
import {
  appendEvent,
  readLead,
  writeLead,
  type HistoryEvent,
  type Lead,
} from "../src/core/context/index.ts";

const cadence = Cadence.parse({});
const now = new Date("2026-03-20T10:00:00.000Z");
const lead: Lead = { slug: "ana", name: "Ana", created_at: "2026-03-01T12:00:00.000Z" };

const sent = (day: string): HistoryEvent => ({
  type: "sent",
  at: `${day}T12:00:00.000Z`,
  channel: "whatsapp-web",
  message: "oi",
});
const replied = (day: string): HistoryEvent => ({
  type: "replied",
  at: `${day}T15:00:00.000Z`,
  summary: "respondeu",
});
const optedOut: HistoryEvent = { type: "opted_out", at: "2026-03-05T12:00:00.000Z" };

describe("nextFollowupAt", () => {
  it("a new lead is due on its created_at date", () => {
    expect(nextFollowupAt(lead, [], cadence, now)).toBe("2026-03-01");
  });

  it("a lead created in the future is due today at the latest", () => {
    const future = { ...lead, created_at: "2026-04-01T00:00:00.000Z" };
    expect(nextFollowupAt(future, [], cadence, now)).toBe("2026-03-20");
  });

  it("uses D+2, D+5, D+12 after the 1st, 2nd and 3rd message", () => {
    expect(nextFollowupAt(lead, [sent("2026-03-01")], cadence, now)).toBe("2026-03-03");
    const two = [sent("2026-03-01"), sent("2026-03-03")];
    expect(nextFollowupAt(lead, two, cadence, now)).toBe("2026-03-08");
    const three = [...two, sent("2026-03-08")];
    expect(nextFollowupAt(lead, three, cadence, now)).toBe("2026-03-20");
  });

  it("goes monthly from the 4th message on", () => {
    const four = ["2026-01-01", "2026-01-03", "2026-01-08", "2026-01-20"].map(sent);
    expect(nextFollowupAt(lead, four, cadence, now)).toBe("2026-02-19");
    expect(nextFollowupAt(lead, [...four, sent("2026-02-19")], cadence, now)).toBe("2026-03-21");
  });

  it("pauses after a reply that follows the last message", () => {
    const history = [sent("2026-03-01"), replied("2026-03-02")];
    expect(nextFollowupAt(lead, history, cadence, now)).toBeNull();
  });

  it("resumes when a message is sent after the reply", () => {
    const history = [sent("2026-03-01"), replied("2026-03-02"), sent("2026-03-04")];
    expect(nextFollowupAt(lead, history, cadence, now)).toBe("2026-03-09");
  });

  it("never schedules a lead that opted out", () => {
    expect(nextFollowupAt(lead, [optedOut], cadence, now)).toBeNull();
    expect(nextFollowupAt(lead, [sent("2026-03-01"), optedOut], cadence, now)).toBeNull();
  });

  it("honors a custom cadence", () => {
    const custom = Cadence.parse({ steps: [1], thenEveryDays: 7 });
    expect(nextFollowupAt(lead, [sent("2026-03-01")], custom, now)).toBe("2026-03-02");
    const two = [sent("2026-03-01"), sent("2026-03-02")];
    expect(nextFollowupAt(lead, two, custom, now)).toBe("2026-03-09");
  });
});

describe("recompute", () => {
  let ws: string;
  beforeEach(() => {
    ws = mkdtempSync(join(tmpdir(), "sonar-cadence-"));
  });
  afterEach(() => rmSync(ws, { recursive: true, force: true }));

  it("writes next_followup_at into the profile", () => {
    writeLead(lead, ws);
    appendEvent("ana", sent("2026-03-01"), ws);
    const result = recomputeLead("ana", cadence, now, ws);
    expect(result).toEqual({ slug: "ana", old: null, new: "2026-03-03", changed: true });
    expect(readLead("ana", ws).next_followup_at).toBe("2026-03-03");
    expect(recomputeLead("ana", cadence, now, ws).changed).toBe(false);
  });

  it("removes next_followup_at when the result is null", () => {
    writeLead({ ...lead, next_followup_at: "2026-03-03" }, ws);
    appendEvent("ana", optedOut, ws);
    const result = recomputeLead("ana", cadence, now, ws);
    expect(result.new).toBeNull();
    const profile = readFileSync(join(ws, "leads", "ana", "profile.md"), "utf8");
    expect(profile).not.toContain("next_followup_at");
  });

  it("recomputes every lead", () => {
    writeLead(lead, ws);
    writeLead({ ...lead, slug: "bia", name: "Bia" }, ws);
    const results = recomputeAll(cadence, now, ws);
    expect(results.map((r) => r.slug)).toEqual(["ana", "bia"]);
    expect(readLead("bia", ws).next_followup_at).toBe("2026-03-01");
  });

  it("keeps a date set by the manager after a reply, and drops an older one", () => {
    writeLead(lead, ws);
    appendEvent("ana", sent("2026-03-01"), ws);
    appendEvent("ana", replied("2026-03-02"), ws);
    setFollowup("ana", "2026-03-01", ws);
    expect(recomputeLead("ana", cadence, now, ws).new).toBeNull();
    setFollowup("ana", "2026-03-25", ws);
    expect(recomputeLead("ana", cadence, now, ws).new).toBe("2026-03-25");
  });

  it("setFollowup validates the date and can clear it", () => {
    writeLead(lead, ws);
    expect(setFollowup("ana", "2026-05-01", ws).next_followup_at).toBe("2026-05-01");
    expect(setFollowup("ana", null, ws).next_followup_at).toBeUndefined();
    expect(() => setFollowup("ana", "2026-02-31", ws)).toThrow(/Invalid date/);
    expect(() => setFollowup("ana", "amanhã", ws)).toThrow(/Invalid date/);
  });
});

describe("readCadence", () => {
  let ws: string;
  beforeEach(() => {
    ws = mkdtempSync(join(tmpdir(), "sonar-cadence-cfg-"));
  });
  afterEach(() => rmSync(ws, { recursive: true, force: true }));

  it("defaults to D+2, D+5, D+12 then 30 days", () => {
    expect(readCadence(ws)).toEqual({ steps: [2, 5, 12], thenEveryDays: 30 });
  });

  it("reads cadence from workspace/config.json, with defaults for the rest", () => {
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, "config.json"), JSON.stringify({ cadence: { steps: [1, 3] } }));
    expect(readCadence(ws)).toEqual({ steps: [1, 3], thenEveryDays: 30 });
  });
});

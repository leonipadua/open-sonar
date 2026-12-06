import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendEvent, readHistory, writeLead } from "../src/core/context/index.ts";
import {
  randomDelayMs,
  remainingToday,
  runSend,
  sendQueue,
  sentToday,
} from "../src/core/action/send/index.ts";
import type { Sender } from "../src/core/action/send/index.ts";

const NOW = new Date("2026-03-10T15:00:00.000Z");
const at = NOW.toISOString();

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-send-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

function lead(slug: string, phone: string | null = "+55 82 99999-0000"): void {
  writeLead({ slug, name: slug.toUpperCase(), phone: phone ?? undefined, created_at: at }, ws);
}

function approve(slug: string, message = `Hello ${slug}`, batch = "2026-03-10"): void {
  appendEvent(slug, { type: "approved", at, batch, message }, ws);
}

class FakeSender implements Sender {
  calls: string[] = [];
  opened = 0;
  closed = 0;
  failOn: string | undefined;
  async open(): Promise<void> {
    this.opened++;
  }
  async send(phone: string, message: string): Promise<void> {
    if (this.failOn === message) throw new Error("boom");
    this.calls.push(`${phone}|${message}`);
  }
  async close(): Promise<void> {
    this.closed++;
  }
}

const yes = () => Promise.resolve(true);

describe("sendQueue", () => {
  it("includes only approved, not yet sent leads with a phone and no opt-out", () => {
    lead("ana");
    approve("ana");
    lead("bia");
    approve("bia");
    appendEvent("bia", { type: "sent", at, channel: "whatsapp-web", message: "Hello bia" }, ws);
    lead("caio");
    approve("caio");
    appendEvent("caio", { type: "opted_out", at }, ws);
    lead("dora", null);
    approve("dora");
    lead("edu");
    appendEvent(
      "edu",
      { type: "drafted", at, message: "m", spin_stage: "situation", rationale: "r", batch: "b" },
      ws,
    );

    expect(sendQueue(ws).map((item) => item.slug)).toEqual(["ana"]);
  });

  it("queues a newly approved message after an earlier one was sent", () => {
    lead("ana");
    approve("ana", "first");
    appendEvent("ana", { type: "sent", at, channel: "whatsapp-web", message: "first" }, ws);
    approve("ana", "second", "2026-03-11");
    expect(sendQueue(ws)).toMatchObject([{ slug: "ana", message: "second", batch: "2026-03-11" }]);
  });
});

describe("daily limit", () => {
  it("counts today's sent events and computes what is left", () => {
    lead("ana");
    appendEvent("ana", { type: "sent", at, channel: "whatsapp-web", message: "x" }, ws);
    appendEvent(
      "ana",
      { type: "sent", at: "2020-01-01T10:00:00.000Z", channel: "whatsapp-web", message: "y" },
      ws,
    );
    expect(sentToday(ws, NOW)).toBe(1);
    expect(remainingToday(30, ws, NOW)).toBe(29);
    expect(remainingToday(1, ws, NOW)).toBe(0);
  });
});

describe("randomDelayMs", () => {
  it("stays within the bounds", () => {
    expect(randomDelayMs(45, 120, () => 0)).toBe(45_000);
    expect(randomDelayMs(45, 120, () => 1)).toBe(120_000);
    expect(randomDelayMs(45, 120, () => 0.5)).toBe(82_500);
    expect(randomDelayMs(120, 45, () => 0)).toBe(45_000);
  });
});

describe("runSend", () => {
  const base = { now: () => NOW, sleep: () => Promise.resolve() };

  it("sends approved messages and records sent with the draft source_url", async () => {
    lead("ana");
    lead("bia");
    appendEvent(
      "ana",
      {
        type: "drafted",
        at,
        message: "Hello ana",
        source_url: "https://example.com/news",
        spin_stage: "situation",
        rationale: "r",
        batch: "2026-03-10",
      },
      ws,
    );
    approve("ana");
    approve("bia");
    const sender = new FakeSender();
    const sleeps: number[] = [];

    const summary = await runSend({
      ...base,
      workspaceDir: ws,
      sender,
      confirm: yes,
      rng: () => 0,
      sleep: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    });

    expect(summary.sent).toEqual(["ana", "bia"]);
    expect(sender.calls).toEqual(["+55 82 99999-0000|Hello ana", "+55 82 99999-0000|Hello bia"]);
    expect(sender.opened).toBe(1);
    expect(sender.closed).toBe(1);
    expect(sleeps).toEqual([45_000]);
    const sent = readHistory("ana", ws).find((event) => event.type === "sent");
    expect(sent).toMatchObject({
      channel: "whatsapp-web",
      message: "Hello ana",
      source_url: "https://example.com/news",
    });
    expect(sendQueue(ws)).toEqual([]);
  });

  it("caps the run by the daily limit from config and by --limit", async () => {
    writeFileSync(join(ws, "config.json"), JSON.stringify({ sending: { dailyLimit: 2 } }));
    for (const slug of ["ana", "bia", "caio"]) {
      lead(slug);
      approve(slug);
    }
    const capped = new FakeSender();
    const summary = await runSend({ ...base, workspaceDir: ws, sender: capped, confirm: yes });
    expect(summary.sent).toEqual(["ana", "bia"]);
    expect(summary.queued).toBe(3);

    const next = new FakeSender();
    const after = await runSend({ ...base, workspaceDir: ws, sender: next, confirm: yes });
    expect(after.sent).toEqual([]);
    expect(next.opened).toBe(0);
  });

  it("honors --limit below the daily limit", async () => {
    for (const slug of ["ana", "bia"]) {
      lead(slug);
      approve(slug);
    }
    const sender = new FakeSender();
    const summary = await runSend({
      ...base,
      workspaceDir: ws,
      sender,
      limit: 1,
      confirm: yes,
    });
    expect(summary.sent).toEqual(["ana"]);
  });

  it("sends nothing when the confirmation is refused", async () => {
    lead("ana");
    approve("ana");
    const sender = new FakeSender();
    const summary = await runSend({
      ...base,
      workspaceDir: ws,
      sender,
      confirm: () => Promise.resolve(false),
    });
    expect(summary.aborted).toBe(true);
    expect(sender.opened).toBe(0);
    expect(sender.calls).toEqual([]);
    expect(readHistory("ana", ws).some((event) => event.type === "sent")).toBe(false);
  });

  it("does not send or ask for confirmation on a dry run", async () => {
    lead("ana");
    approve("ana");
    const sender = new FakeSender();
    let asked = false;
    const summary = await runSend({
      ...base,
      workspaceDir: ws,
      sender,
      dryRun: true,
      confirm: () => {
        asked = true;
        return Promise.resolve(true);
      },
    });
    expect(summary.dryRun).toBe(true);
    expect(summary.planned.map((item) => item.slug)).toEqual(["ana"]);
    expect(asked).toBe(false);
    expect(sender.opened).toBe(0);
    expect(sender.calls).toEqual([]);
  });

  it("stops at the first error and records send_failed", async () => {
    for (const slug of ["ana", "bia", "caio"]) {
      lead(slug);
      approve(slug);
    }
    const sender = new FakeSender();
    sender.failOn = "Hello bia";

    const summary = await runSend({ ...base, workspaceDir: ws, sender, confirm: yes });

    expect(summary.sent).toEqual(["ana"]);
    expect(summary.failed).toEqual({ slug: "bia", error: "boom" });
    expect(sender.closed).toBe(1);
    expect(readHistory("bia", ws).at(-1)).toMatchObject({
      type: "send_failed",
      channel: "whatsapp-web",
      error: "boom",
      batch: "2026-03-10",
    });
    expect(readHistory("bia", ws).some((event) => event.type === "sent")).toBe(false);
    expect(readHistory("caio", ws).map((event) => event.type)).toEqual(["approved"]);
  });
});

describe("scheduled runs never send", () => {
  it("blocks when SONAR_SCHEDULED=1", async () => {
    const { blockedBySchedule } = await import("../scripts/commands/send.ts");
    expect(blockedBySchedule({ SONAR_SCHEDULED: "1" })).toBe(true);
    expect(blockedBySchedule({})).toBe(false);
  });
});

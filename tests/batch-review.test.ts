import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { approveAllPending, collectBatch, decide } from "../src/core/action/batch.ts";
import { appendEvent, readHistory, writeLead } from "../src/core/context/index.ts";

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-review-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

const DATE = "2026-03-10";
let tick = 0;
function at(): string {
  tick++;
  return new Date(Date.UTC(2026, 2, 10, 0, tick)).toISOString();
}

function lead(slug: string, message: string): void {
  writeLead({ slug, name: slug, created_at: at() }, ws);
  appendEvent(
    slug,
    {
      type: "drafted",
      at: at(),
      message,
      spin_stage: "problem",
      rationale: "motivo",
      batch: DATE,
    },
    ws,
  );
}

function statuses(): Record<string, string> {
  const entries = collectBatch(DATE, ws).items.map((item) => [item.slug, item.status]);
  return Object.fromEntries(entries);
}

function seed(): void {
  for (const slug of ["ana", "bia", "caio", "duda", "edu"]) lead(slug, `Oi ${slug}`);
  decide("bia", DATE, "approve", { message: "Oi Bia editada" }, ws);
  decide("caio", DATE, "reject", { reason: "frio" }, ws);
  appendEvent("duda", { type: "sent", at: at(), channel: "whatsapp-web", message: "Oi duda" }, ws);
  appendEvent("edu", { type: "opted_out", at: at() }, ws);
}

describe("approveAllPending", () => {
  it("approves only the pending items, with their current message", () => {
    lead("fabi", "Oi fabi");
    seed();
    const result = approveAllPending(DATE, ws);
    expect(result.approved).toBe(2);
    expect(statuses()).toEqual({
      ana: "approved",
      bia: "approved",
      caio: "rejected",
      duda: "sent",
      edu: "skipped",
      fabi: "approved",
    });
    const approved = readHistory("ana", ws).find((event) => event.type === "approved");
    expect(approved).toMatchObject({ batch: DATE, message: "Oi ana" });
    expect(result.counts.pending).toBe(0);
    expect(result.counts.approved).toBe(3);
  });

  it("keeps sent, rejected and opted-out histories untouched", () => {
    seed();
    const before = ["caio", "duda", "edu"].map((slug) => readHistory(slug, ws));
    approveAllPending(DATE, ws);
    expect(["caio", "duda", "edu"].map((slug) => readHistory(slug, ws))).toEqual(before);
    const bia = readHistory("bia", ws).filter((event) => event.type === "approved");
    expect(bia).toHaveLength(1);
    expect(bia[0]).toMatchObject({ message: "Oi Bia editada" });
  });

  it("is idempotent", () => {
    seed();
    approveAllPending(DATE, ws);
    const length = readHistory("ana", ws).length;
    const again = approveAllPending(DATE, ws);
    expect(again.approved).toBe(0);
    expect(readHistory("ana", ws)).toHaveLength(length);
  });

  it("does nothing for a date without a batch", () => {
    expect(approveAllPending("2030-01-01", ws).approved).toBe(0);
  });
});

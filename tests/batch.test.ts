import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  collectBatch,
  decide,
  listBatches,
  renderBatchMarkdown,
  writeBatch,
} from "../src/core/action/batch.ts";
import { appendEvent, Batch, readHistory, writeLead } from "../src/core/context/index.ts";

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-batch-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

const DATE = "2026-03-10";
let tick = 0;
function at(): string {
  tick++;
  return new Date(Date.UTC(2026, 2, 10, 0, tick)).toISOString();
}

function lead(slug: string, name: string, company?: string): void {
  writeLead({ slug, name, company, phone: "+5582999990000", created_at: at() }, ws);
}

function draft(slug: string, message: string, batch = DATE, source_url?: string): void {
  appendEvent(
    slug,
    {
      type: "drafted",
      at: at(),
      message,
      source_url,
      spin_stage: "problem",
      rationale: "Porque a fonte fala de custo.",
      batch,
    },
    ws,
  );
}

function event(slug: string, data: Record<string, unknown>): void {
  appendEvent(slug, { at: at(), ...data }, ws);
}

describe("collectBatch", () => {
  it("derives every status from the history", () => {
    for (const [slug, name] of [
      ["ana", "Ana"],
      ["bia", "Bia"],
      ["caio", "Caio"],
      ["duda", "Duda"],
      ["edu", "Edu"],
    ]) {
      lead(slug, name);
      draft(slug, `Oi ${name}`);
    }
    event("bia", { type: "approved", batch: DATE, message: "Oi Bia" });
    event("caio", { type: "rejected", batch: DATE, reason: "frio" });
    event("duda", { type: "approved", batch: DATE, message: "Oi Duda" });
    event("duda", { type: "sent", channel: "whatsapp-web", message: "Oi Duda" });
    event("edu", { type: "opted_out" });

    const byStatus = Object.fromEntries(
      collectBatch(DATE, ws).items.map((item) => [item.slug, item.status]),
    );
    expect(byStatus).toEqual({
      ana: "pending",
      bia: "approved",
      caio: "rejected",
      duda: "sent",
      edu: "skipped",
    });
  });

  it("uses the latest draft of the batch and ignores other batches", () => {
    lead("ana", "Ana");
    draft("ana", "primeira");
    draft("ana", "segunda");
    draft("ana", "outro dia", "2026-03-11");
    const items = collectBatch(DATE, ws).items;
    expect(items).toHaveLength(1);
    expect(items[0].message).toBe("segunda");
  });

  it("shows the approved (edited) message", () => {
    lead("ana", "Ana");
    draft("ana", "original");
    event("ana", { type: "approved", batch: DATE, message: "editada" });
    expect(collectBatch(DATE, ws).items[0].message).toBe("editada");
  });
});

describe("renderBatchMarkdown", () => {
  it("lists the draft, source, rationale and the nothing-sent footer", () => {
    lead("ana", "Ana", "Clínica Sol");
    lead("bia", "Bia");
    draft("ana", "Oi Ana\nVi a notícia.", DATE, "https://example.com/noticia");
    draft("bia", "Oi Bia");
    const md = renderBatchMarkdown(collectBatch(DATE, ws));
    expect(md).toContain(`# Follow-ups — ${DATE}`);
    expect(md).toContain("## Ana (Clínica Sol)");
    expect(md).toContain("> Oi Ana\n> Vi a notícia.");
    expect(md).toContain("https://example.com/noticia");
    expect(md).toContain("sem fonte externa");
    expect(md).toContain("Porque a fonte fala de custo.");
    expect(md).toContain("2 pendente");
    expect(md).toContain("Nada foi enviado");
    expect(md).toContain(`open-sonar.localhost/lote/${DATE}`);
  });
});

describe("writeBatch", () => {
  it("writes the markdown and a JSON that matches the Batch schema", () => {
    lead("ana", "Ana");
    lead("edu", "Edu");
    draft("ana", "Oi Ana");
    draft("edu", "Oi Edu");
    event("edu", { type: "opted_out" });
    const result = writeBatch(DATE, ws);
    expect(existsSync(result.markdownPath)).toBe(true);
    expect(result.markdownPath).toContain(`batch_followups_${DATE}.md`);
    const json = Batch.parse(JSON.parse(readFileSync(result.jsonPath, "utf8")));
    expect(json).toEqual({ date: DATE, items: [{ slug: "ana", status: "pending" }] });
    expect(result.counts.pending).toBe(1);
    expect(result.counts.skipped).toBe(1);
  });
});

describe("decide", () => {
  it("records the edited message on approve", () => {
    lead("ana", "Ana");
    draft("ana", "original");
    const result = decide("ana", DATE, "approve", { message: "  editada  " }, ws);
    const last = readHistory("ana", ws).at(-1);
    expect(last).toMatchObject({ type: "approved", batch: DATE, message: "editada" });
    expect(result.view.items[0].status).toBe("approved");
    expect(readFileSync(result.markdownPath, "utf8")).toContain("> editada");
  });

  it("approves the drafted message by default and records a rejection reason", () => {
    lead("ana", "Ana");
    lead("bia", "Bia");
    draft("ana", "original");
    draft("bia", "outra");
    decide("ana", DATE, "approve", {}, ws);
    decide("bia", DATE, "reject", { reason: "tom errado" }, ws);
    expect(readHistory("ana", ws).at(-1)).toMatchObject({ type: "approved", message: "original" });
    expect(readHistory("bia", ws).at(-1)).toMatchObject({ type: "rejected", reason: "tom errado" });
  });

  it("refuses without a draft in that batch and after sent", () => {
    lead("ana", "Ana");
    draft("ana", "original", "2026-03-11");
    expect(() => decide("ana", DATE, "approve", {}, ws)).toThrow(/No draft/);
    expect(() => decide("zzz", DATE, "approve", {}, ws)).toThrow(/No draft/);
    draft("ana", "original");
    event("ana", { type: "sent", channel: "whatsapp-web", message: "original" });
    expect(() => decide("ana", DATE, "reject", {}, ws)).toThrow(/already sent/);
  });
});

describe("listBatches", () => {
  it("returns dates from drafts and files, newest first", () => {
    expect(listBatches(ws)).toEqual([]);
    lead("ana", "Ana");
    draft("ana", "a", "2026-03-01");
    draft("ana", "b", "2026-03-12");
    writeBatch("2026-03-05", ws);
    expect(listBatches(ws)).toEqual(["2026-03-12", "2026-03-05", "2026-03-01"]);
  });
});

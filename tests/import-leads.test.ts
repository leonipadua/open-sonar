import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { importLeadDrafts, sanitizeFileName, saveToInbox } from "../src/core/action/index.ts";
import { listLeads } from "../src/core/context/index.ts";

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-import-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

describe("importLeadDrafts", () => {
  it("creates leads and returns their slugs", () => {
    const result = importLeadDrafts(
      [
        { name: "Maria Silva", phone: "(82) 99999-1234", company: "Padaria Sol" },
        { name: "João", email: "joao@example.com" },
      ],
      ws,
    );
    expect(result.created).toEqual(["maria-silva", "joao"]);
    expect(result.skipped).toEqual([]);
    const leads = listLeads(ws);
    expect(leads.map((lead) => lead.slug)).toEqual(["joao", "maria-silva"]);
    expect(leads.find((lead) => lead.slug === "maria-silva")?.phone).toBe("+5582999991234");
  });

  it("skips duplicates by phone and by email, within and across runs", () => {
    const drafts = [
      { name: "Maria", phone: "82999991234", email: "maria@example.com" },
      { name: "Maria 2", phone: "+55 82 99999-1234" },
      { name: "Maria 3", email: "MARIA@example.com" },
      { name: "  " },
    ];
    const first = importLeadDrafts(drafts, ws);
    expect(first.created).toEqual(["maria"]);
    expect(first.skipped).toEqual([
      { name: "Maria 2", reason: "duplicate phone" },
      { name: "Maria 3", reason: "duplicate email" },
      { name: "(no name)", reason: "missing name" },
    ]);

    const second = importLeadDrafts(drafts.slice(0, 3), ws);
    expect(second.created).toEqual([]);
    expect(second.skipped).toHaveLength(3);
    expect(listLeads(ws)).toHaveLength(1);
  });
});

describe("inbox uploads", () => {
  it("never trusts the client path or characters", () => {
    expect(sanitizeFileName("../../etc/Contatos Março.CSV")).toBe("Contatos-Marco.csv");
    expect(sanitizeFileName("C:\\temp\\leads (1).xlsx")).toBe("leads-1.xlsx");
    expect(sanitizeFileName("...")).toBe("arquivo");
  });

  it("stores supported files in workspace/inbox and rejects the rest", () => {
    const stored = saveToInbox("leads.csv", new TextEncoder().encode("Nome\nAna\n"), ws);
    expect(stored).toMatch(/^\d{4}-\d{2}-\d{2}T[\d-]+Z-leads\.csv$/);
    expect(existsSync(join(ws, "inbox", stored))).toBe(true);
    expect(() => saveToInbox("virus.exe", new Uint8Array(1), ws)).toThrow(/Unsupported/);
  });
});

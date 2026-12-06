import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  mapColumns,
  normalizeFile,
  normalizePhone,
  rowsToLeadDrafts,
  UnsupportedFormatError,
} from "../src/core/ingestion/index.ts";
import { listLeads } from "../src/core/context/index.ts";
import {
  importDrafts,
  normalizeToWorkspace,
  parseDraftsJson,
} from "../scripts/commands/normalize.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sonar-ingest-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function write(name: string, content: string | Uint8Array): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

/** A valid one-page PDF with computed xref offsets. */
function minimalPdf(text: string): string {
  const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R " +
      "/Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return body;
}

describe("normalizeFile", () => {
  it("parses csv with ; delimiter and strips the UTF-8 BOM", async () => {
    const path = write(
      "leads.csv",
      "\uFEFFNome;Telefone;Empresa\nMaria Silva;(82) 99999-1234;Clínica Sorriso\n;;\nJoão;82 3333-1234;\n",
    );
    const result = await normalizeFile(path);
    expect(result.kind).toBe("table");
    expect(result.table?.headers).toEqual(["Nome", "Telefone", "Empresa"]);
    expect(result.table?.rows).toEqual([
      ["Maria Silva", "(82) 99999-1234", "Clínica Sorriso"],
      ["João", "82 3333-1234", ""],
    ]);
    expect(result.markdown).toContain("| Nome | Telefone | Empresa |");
    expect(result.markdown).toContain("| --- | --- | --- |");
  });

  it("escapes pipes and drops empty columns", async () => {
    const path = write("a.csv", "Nome,Vazio,Obs\nAna,,a|b\n");
    const result = await normalizeFile(path);
    expect(result.table?.headers).toEqual(["Nome", "Obs"]);
    expect(result.markdown).toContain("| Ana | a\\|b |");
  });

  it("passes txt and md through unchanged", async () => {
    expect((await normalizeFile(write("n.txt", "Maria - 8299\n"))).markdown).toBe("Maria - 8299\n");
    const md = await normalizeFile(write("n.md", "# Leads\n- Ana\n"));
    expect(md).toEqual({ markdown: "# Leads\n- Ana\n", kind: "text" });
  });

  it("reads the first non-empty sheet of an xlsx", async () => {
    const ExcelJS = await import("exceljs");
    const lib = (ExcelJS as unknown as { default?: typeof ExcelJS }).default ?? ExcelJS;
    const workbook = new lib.Workbook();
    workbook.addWorksheet("Vazia");
    const sheet = workbook.addWorksheet("Leads");
    sheet.addRow(["Nome", "Celular", "E-mail"]);
    sheet.addRow(["Maria Silva", "82999991234", "maria@example.com"]);
    const path = join(dir, "leads.xlsx");
    await workbook.xlsx.writeFile(path);

    const result = await normalizeFile(path);
    expect(result.kind).toBe("table");
    expect(result.table?.headers).toEqual(["Nome", "Celular", "E-mail"]);
    expect(result.table?.rows).toEqual([["Maria Silva", "82999991234", "maria@example.com"]]);
    expect(result.markdown).toContain("| Maria Silva | 82999991234 | maria@example.com |");
  });

  it("extracts text from a pdf", async () => {
    const path = write("lista.pdf", Buffer.from(minimalPdf("Maria Silva 82999991234"), "latin1"));
    const result = await normalizeFile(path);
    expect(result.kind).toBe("text");
    expect(result.markdown).toContain("Maria Silva");
  });

  it("converts a docx", async () => {
    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        "</Types>",
    );
    zip.file(
      "_rels/.rels",
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        "</Relationships>",
    );
    zip.file(
      "word/document.xml",
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        "<w:body><w:p><w:r><w:t>Maria Silva da Clinica</w:t></w:r></w:p></w:body></w:document>",
    );
    const path = write("lista.docx", await zip.generateAsync({ type: "uint8array" }));

    const result = await normalizeFile(path);
    expect(result.kind).toBe("text");
    expect(result.markdown).toContain("Maria Silva da Clinica");
  });

  it("rejects unsupported formats with a typed error", async () => {
    const path = write("deck.pptx", "x");
    await expect(normalizeFile(path)).rejects.toBeInstanceOf(UnsupportedFormatError);
    await expect(normalizeFile(path)).rejects.toThrow(/xlsx, \.csv, \.pdf, \.docx, \.txt, \.md/);
  });
});

describe("mapColumns", () => {
  it("maps PT headers with accents, case and spacing", () => {
    const { mapping, unmapped } = mapColumns([
      "Nome Completo",
      "WhatsApp",
      "E-mail",
      "Negócio",
      "Função",
      "Origem",
      "Observações",
      "Cidade",
    ]);
    expect(mapping).toEqual({
      name: 0,
      phone: 1,
      email: 2,
      company: 3,
      role: 4,
      source: 5,
      notes: 6,
    });
    expect(unmapped).toEqual(["Cidade"]);
  });

  it("maps EN headers", () => {
    const { mapping } = mapColumns(["Full Name", "Mobile", "Mail", "Company", "Job Title"]);
    expect(mapping).toEqual({ name: 0, phone: 1, email: 2, company: 3, role: 4 });
  });
});

describe("rowsToLeadDrafts", () => {
  it("builds drafts with normalized phones and drops empty rows", () => {
    const table = {
      headers: ["Nome", "Tel", "Empresa"],
      rows: [
        ["Maria", "(82) 99999-1234", "Sorriso"],
        ["", "", ""],
        ["", "", "Só Empresa"],
      ],
    };
    const { mapping } = mapColumns(table.headers);
    expect(rowsToLeadDrafts(table, mapping)).toEqual([
      { name: "Maria", phone: "+5582999991234", company: "Sorriso" },
      { name: "Só Empresa", company: "Só Empresa" },
    ]);
  });
});

describe("normalizePhone", () => {
  it("adds 55 to Brazilian numbers without country code", () => {
    expect(normalizePhone("(82) 99999-1234")).toBe("+5582999991234");
    expect(normalizePhone("82 3333-1234")).toBe("+558233331234");
    expect(normalizePhone("082999991234")).toBe("+5582999991234");
  });

  it("keeps an explicit country code", () => {
    expect(normalizePhone("+1 (415) 555-0100")).toBe("+14155550100");
    expect(normalizePhone("55 82 99999-1234")).toBe("+5582999991234");
    expect(normalizePhone("0044 20 7946 0958")).toBe("+442079460958");
  });

  it("leaves unrecognized numbers as digits and handles empty input", () => {
    expect(normalizePhone("12345")).toBe("12345");
    expect(normalizePhone("abc")).toBe("");
  });
});

describe("normalize command", () => {
  it("writes the Markdown into the workspace and detects the mapping", async () => {
    const ws = join(dir, "ws");
    const file = write("contatos.csv", "Nome;Celular\nMaria;82999991234\n");
    const output = await normalizeToWorkspace(file, { workspaceDir: ws });
    expect(output.path).toBe(join(ws, "normalized", "contatos.md"));
    expect(output.kind).toBe("table");
    expect(output.mapping).toEqual({ name: "Nome", phone: "Celular" });
    expect(readFileSync(output.path, "utf8")).toContain("| Maria | 82999991234 |");
  });

  it("imports leads and dedups by phone and email, including across runs", async () => {
    const ws = join(dir, "ws");
    const file = write(
      "leads.csv",
      "Nome;Telefone;Email\nMaria Silva;(82) 99999-1234;maria@example.com\nMaria S.;+55 82 99999-1234;\nJoão;;JOAO@example.com\nJoão Dois;;joao@example.com\n",
    );
    const output = await normalizeToWorkspace(file, { workspaceDir: ws });
    const first = importDrafts(output.drafts ?? [], ws);
    expect(first.created.map((lead) => lead.name)).toEqual(["Maria Silva", "João"]);
    expect(first.skipped).toEqual([
      { name: "Maria S.", reason: "duplicate phone" },
      { name: "João Dois", reason: "duplicate email" },
    ]);
    expect(listLeads(ws).map((lead) => lead.slug)).toEqual(["joao", "maria-silva"]);

    const second = importDrafts(output.drafts ?? [], ws);
    expect(second.created).toHaveLength(0);
    expect(second.skipped).toHaveLength(4);
  });

  it("validates the drafts JSON used by the free-text flow", () => {
    expect(parseDraftsJson('[{"name":"Ana","phone":"8299"}]')).toEqual([
      { name: "Ana", phone: "8299" },
    ]);
    expect(() => parseDraftsJson('{"name":"Ana"}')).toThrow(/array/);
    expect(() => parseDraftsJson('[{"phone":"1"}]')).toThrow(/no name/);
  });
});

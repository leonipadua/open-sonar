import { readFile } from "node:fs/promises";
import { extname } from "node:path";

export const SUPPORTED_EXTENSIONS = [".xlsx", ".csv", ".pdf", ".docx", ".txt", ".md"] as const;

export class UnsupportedFormatError extends Error {
  constructor(extension: string) {
    super(
      `Unsupported file format "${extension || "(no extension)"}". ` +
        `Supported formats: ${SUPPORTED_EXTENSIONS.join(", ")}.`,
    );
    this.name = "UnsupportedFormatError";
  }
}

export type Table = { headers: string[]; rows: string[][] };

export type NormalizedFile = {
  markdown: string;
  kind: "table" | "text";
  table?: Table;
};

/** CJS packages expose their API on `default` under native ESM and on the namespace elsewhere. */
async function load<T>(loading: Promise<T>): Promise<T> {
  const mod = await loading;
  const inner = (mod as { default?: T }).default;
  return inner ?? mod;
}

function escapeCell(cell: string): string {
  return cell.replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
}

/**
 * Trims cells, drops empty rows and columns with no data (a header alone does not count),
 * pads rows to equal width.
 */
export function cleanTable(grid: string[][]): Table | null {
  const trimmed = grid.map((row) => row.map((cell) => String(cell ?? "").trim()));
  const rows = trimmed.filter((row) => row.some((cell) => cell !== ""));
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((row) => row.length));
  const padded = rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
  const columns = Array.from({ length: width }, (_, c) => c);
  const data = padded.length > 1 ? padded.slice(1) : padded;
  const keep = columns.filter((c) => data.some((row) => row[c] !== ""));
  const compact = padded.map((row) => keep.map((c) => row[c]));
  const [headers, ...body] = compact;
  return { headers, rows: body };
}

export function tableToMarkdown(table: Table): string {
  const headers = table.headers.map((header, i) => escapeCell(header) || `col ${i + 1}`);
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...table.rows.map((row) => `| ${row.map(escapeCell).join(" | ")} |`),
  ];
  return `${lines.join("\n")}\n`;
}

function tableResult(grid: string[][]): NormalizedFile {
  const table = cleanTable(grid);
  if (!table) return { markdown: "", kind: "table", table: { headers: [], rows: [] } };
  return { markdown: tableToMarkdown(table), kind: "table", table };
}

async function fromXlsx(path: string): Promise<NormalizedFile> {
  const ExcelJS = await load(import("exceljs"));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(path);
  for (const sheet of workbook.worksheets) {
    const grid: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= sheet.columnCount; c++) cells.push(row.getCell(c).text ?? "");
      grid.push(cells);
    });
    if (cleanTable(grid)) return tableResult(grid);
  }
  return { markdown: "", kind: "table", table: { headers: [], rows: [] } };
}

async function fromCsv(path: string): Promise<NormalizedFile> {
  const Papa = await load(import("papaparse"));
  const text = (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
  const parsed = Papa.parse<string[]>(text, {
    delimitersToGuess: [",", ";", "\t", "|"],
    skipEmptyLines: "greedy",
  });
  return tableResult(parsed.data);
}

async function fromPdf(path: string): Promise<NormalizedFile> {
  const { extractText } = await import("unpdf");
  const data = new Uint8Array(await readFile(path));
  const { text } = await extractText(data, { mergePages: true });
  return { markdown: `${text.trim()}\n`, kind: "text" };
}

type MammothApi = {
  convertToMarkdown?: (input: { path: string }) => Promise<{ value: string }>;
  extractRawText: (input: { path: string }) => Promise<{ value: string }>;
};

async function fromDocx(path: string): Promise<NormalizedFile> {
  const mammoth = (await load(import("mammoth"))) as unknown as MammothApi;
  const result = mammoth.convertToMarkdown
    ? await mammoth.convertToMarkdown({ path })
    : await mammoth.extractRawText({ path });
  return { markdown: `${result.value.trim()}\n`, kind: "text" };
}

/** Converts any supported input file to Markdown. Tables also come back structured. */
export async function normalizeFile(path: string): Promise<NormalizedFile> {
  const extension = extname(path).toLowerCase();
  switch (extension) {
    case ".xlsx":
      return fromXlsx(path);
    case ".csv":
      return fromCsv(path);
    case ".pdf":
      return fromPdf(path);
    case ".docx":
      return fromDocx(path);
    case ".txt":
    case ".md":
      return { markdown: await readFile(path, "utf8"), kind: "text" };
    default:
      throw new UnsupportedFormatError(extension);
  }
}

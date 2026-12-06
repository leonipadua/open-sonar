"use server";

import { revalidatePath } from "next/cache";
import { importInboxTable, MAX_UPLOAD_BYTES, previewInboxFile, saveToInbox } from "@/core/action";
import { UnsupportedFormatError } from "@/core/ingestion";
import type { LeadField } from "@/core/ingestion";

export type UploadState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "text"; normalizedPath: string }
  | {
      status: "table";
      stored: string;
      normalizedPath: string;
      headers: string[];
      rowCount: number;
      previewRows: string[][];
      mapping: Partial<Record<LeadField, number>>;
    };

export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; created: string[]; skipped: { name: string; reason: string }[] };

const FIELDS: LeadField[] = ["name", "phone", "email", "company", "role", "source", "notes"];

export async function uploadLeadsFile(
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Escolha um arquivo para enviar." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { status: "error", message: "O arquivo passa de 10 MB. Envie uma versão menor." };
  }
  try {
    const stored = saveToInbox(file.name, new Uint8Array(await file.arrayBuffer()));
    const preview = await previewInboxFile(stored);
    if (preview.kind === "text") return { status: "text", normalizedPath: preview.normalizedPath };
    return { status: "table", stored, ...preview };
  } catch (error) {
    if (error instanceof UnsupportedFormatError) {
      return {
        status: "error",
        message: "Formato não suportado. Envie .xlsx, .csv, .pdf, .docx, .txt ou .md.",
      };
    }
    return { status: "error", message: "Não foi possível ler esse arquivo. Confira se ele abre." };
  }
}

export async function importLeadsFile(
  _prev: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const stored = formData.get("stored");
  if (typeof stored !== "string") return { status: "error", message: "Arquivo não encontrado." };
  const mapping: Partial<Record<LeadField, number>> = {};
  for (const field of FIELDS) {
    const value = formData.get(`map_${field}`);
    if (typeof value === "string" && value !== "") mapping[field] = Number(value);
  }
  try {
    const { created, skipped } = await importInboxTable(stored, mapping);
    revalidatePath("/");
    revalidatePath("/leads");
    return { status: "done", created, skipped };
  } catch {
    return {
      status: "error",
      message: "Não foi possível importar. Mapeie ao menos nome, empresa, e-mail ou telefone.",
    };
  }
}

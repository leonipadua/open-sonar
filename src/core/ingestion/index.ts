export const layer = "ingestion" as const;

export { normalizeFile, UnsupportedFormatError, SUPPORTED_EXTENSIONS } from "./normalize.ts";
export type { NormalizedFile, Table } from "./normalize.ts";
export { mapColumns, rowsToLeadDrafts, normalizePhone, phoneKey, LEAD_FIELDS } from "./columns.ts";
export type { ColumnMapping, LeadDraft, LeadField } from "./columns.ts";

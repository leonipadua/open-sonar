export const LEAD_FIELDS = [
  "name",
  "phone",
  "email",
  "company",
  "role",
  "source",
  "notes",
] as const;
export type LeadField = (typeof LEAD_FIELDS)[number];

export type LeadDraft = {
  name: string;
  phone?: string;
  email?: string;
  company?: string;
  role?: string;
  source?: string;
  notes?: string;
};

export type ColumnMapping = {
  mapping: Partial<Record<LeadField, number>>;
  unmapped: string[];
};

const SYNONYMS: Record<LeadField, string[]> = {
  name: ["nome", "nome completo", "cliente", "contato", "name", "full name"],
  phone: ["telefone", "celular", "whatsapp", "fone", "tel", "phone", "mobile"],
  email: ["e-mail", "email", "mail"],
  company: ["empresa", "companhia", "negocio", "company", "business"],
  role: ["cargo", "funcao", "role", "title", "job title"],
  source: ["origem", "fonte", "canal", "source", "lead source"],
  notes: ["observacoes", "obs", "notas", "anotacoes", "comentarios", "notes", "comments"],
};

/** Lowercase, accent-free, single-spaced. */
export function normalizeHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const NORMALIZED_SYNONYMS: Record<LeadField, string[]> = Object.fromEntries(
  LEAD_FIELDS.map((field) => [field, SYNONYMS[field].map(normalizeHeader)]),
) as Record<LeadField, string[]>;

/** Maps header positions to lead fields by PT/EN synonyms. Each column is used at most once. */
export function mapColumns(headers: string[]): ColumnMapping {
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();
  const mapping: Partial<Record<LeadField, number>> = {};
  for (const field of LEAD_FIELDS) {
    const index = normalized.findIndex(
      (header, i) => !used.has(i) && NORMALIZED_SYNONYMS[field].includes(header),
    );
    if (index !== -1) {
      mapping[field] = index;
      used.add(index);
    }
  }
  const unmapped = headers.filter((header, i) => !used.has(i) && header.trim() !== "");
  return { mapping, unmapped };
}

/**
 * Digits only, keeping a leading +. Brazilian numbers (10-11 digits, optional leading 0) get the
 * 55 country code. Known country codes are returned as +digits; anything else stays as digits.
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits === "") return "";
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00") && digits.length > 6) return `+${digits.slice(2)}`;
  const local = digits.replace(/^0+/, "");
  if (local.length === 10 || local.length === 11) return `+55${local}`;
  if (local.startsWith("55") && (local.length === 12 || local.length === 13)) return `+${local}`;
  return digits;
}

/** Comparison key for phone dedup: digits only. */
export function phoneKey(phone: string): string {
  return normalizePhone(phone).replace(/\D/g, "");
}

/** Builds lead drafts from table rows. Rows without name, company, email or phone are dropped. */
export function rowsToLeadDrafts(
  table: { headers: string[]; rows: string[][] },
  mapping: Partial<Record<LeadField, number>>,
): LeadDraft[] {
  const drafts: LeadDraft[] = [];
  for (const row of table.rows) {
    const value = (field: LeadField): string | undefined => {
      const index = mapping[field];
      if (index === undefined) return undefined;
      const cell = (row[index] ?? "").trim();
      return cell === "" ? undefined : cell;
    };
    const name = value("name") ?? value("company") ?? value("email") ?? value("phone");
    if (!name) continue;
    const draft: LeadDraft = { name };
    const phone = value("phone");
    if (phone) draft.phone = normalizePhone(phone);
    for (const field of ["email", "company", "role", "source", "notes"] as const) {
      const cell = value(field);
      if (cell) draft[field] = cell;
    }
    drafts.push(draft);
  }
  return drafts;
}

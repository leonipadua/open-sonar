import type { HistoryEvent, Lead } from "@/core/context";

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(iso: string): string {
  // A bare YYYY-MM-DD parses as UTC midnight and would show the previous day west of UTC.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return formatBatchDate(iso);
  const time = Date.parse(iso);
  return Number.isNaN(time) ? iso : dateFormat.format(time);
}

export function formatDateTime(iso: string): string {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? iso : dateTimeFormat.format(time);
}

/** Batch dates are plain YYYY-MM-DD; format them without a timezone shift. */
export function formatBatchDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

export const STAGE_LABELS: Record<NonNullable<Lead["stage"]>, string> = {
  situation: "Situação",
  problem: "Problema",
  implication: "Implicação",
  "need-payoff": "Necessidade de solução",
};

export const EVENT_LABELS: Record<HistoryEvent["type"], string> = {
  researched: "Pesquisado",
  drafted: "Mensagem rascunhada",
  approved: "Aprovada",
  rejected: "Rejeitada",
  sent: "Enviada",
  send_failed: "Falha no envio",
  replied: "Respondeu",
  opted_out: "Pediu para sair",
};

export const CHANNEL_LABELS: Record<string, string> = {
  "whatsapp-web": "WhatsApp Web",
  "claude-in-chrome": "Claude no Chrome",
  coexistence: "Coexistence",
};

/** Only http(s) links are rendered as anchors; anything else stays plain text. */
export function safeHref(url: string): string | null {
  return /^https?:\/\//i.test(url) ? url : null;
}

export const SKIP_REASONS: Record<string, string> = {
  "duplicate phone": "telefone repetido",
  "duplicate email": "e-mail repetido",
  "missing name": "sem nome",
};

export const FIELD_LABELS = {
  name: "Nome",
  phone: "Telefone",
  email: "E-mail",
  company: "Empresa",
  role: "Cargo",
  source: "Origem",
  notes: "Observações",
} as const;

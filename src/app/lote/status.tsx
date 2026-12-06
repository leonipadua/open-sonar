import type { BatchCounts, BatchItemStatus } from "@/core/action";

export const STATUS_LABELS: Record<BatchItemStatus, string> = {
  pending: "Pendente",
  approved: "Aprovado",
  rejected: "Descartado",
  sent: "Enviado",
  skipped: "Ignorado (opt-out)",
};

const TONES: Record<BatchItemStatus, string> = {
  pending: "border-warn-line bg-warn-soft text-warn",
  approved: "border-ok/30 bg-ok-soft text-ok",
  rejected: "border-danger/30 bg-danger-soft text-danger",
  sent: "border-accent/30 bg-accent-soft text-accent-strong",
  skipped: "border-line bg-sunken text-muted",
};

export const STATUS_ORDER: BatchItemStatus[] = [
  "pending",
  "approved",
  "rejected",
  "sent",
  "skipped",
];

export function StatusBadge({ status }: { status: BatchItemStatus }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Counts by status, hiding the zeros. */
export function CountsLine({ counts }: { counts: BatchCounts }) {
  const present = STATUS_ORDER.filter((status) => counts[status] > 0);
  if (present.length === 0) return <span className="text-muted">Sem follow-ups</span>;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {present.map((status) => (
        <li key={status} className="text-sm">
          <span className="font-semibold">{counts[status]}</span>{" "}
          <span className="text-muted">{STATUS_LABELS[status].toLowerCase()}</span>
        </li>
      ))}
    </ul>
  );
}

export const NOT_SENT_NOTE =
  "Aprovar não envia nada. O envio é uma etapa separada: peça ao seu agente “enviar aprovados” (skill sonar-send).";

"use client";

import { useState, useTransition } from "react";
import type { BatchItem } from "@/core/action";
import { safeHref, STAGE_LABELS } from "../_lib/format";
import { approveItem, rejectItem } from "./actions";
import { StatusBadge } from "./status";

export const MESSAGE_LIMIT = 700;

function stageLabel(stage: string): string {
  return stage in STAGE_LABELS ? STAGE_LABELS[stage as keyof typeof STAGE_LABELS] : stage;
}

function Source({ url }: { url?: string }) {
  if (!url) return <span className="text-muted">sem fonte externa — ângulo do DNA</span>;
  const href = safeHref(url);
  if (!href) return <span className="break-all">{url}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="break-all">
      {url}
    </a>
  );
}

export function ReviewCard({ date, item }: { date: string; item: BatchItem }) {
  const [text, setText] = useState(item.message);
  const [discarding, setDiscarding] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const readOnly = item.status === "sent" || item.status === "skipped";
  const over = text.length > MESSAGE_LIMIT;
  const edited = text.trim() !== item.message.trim();
  const approveLabel = item.status === "approved" ? "Salvar edição e aprovar" : "Aprovar";

  function run(action: () => ReturnType<typeof approveItem>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
      else setDiscarding(false);
    });
  }

  return (
    <article className="card px-5 py-5" aria-labelledby={`lead-${item.slug}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`lead-${item.slug}`} className="text-lg font-semibold">
            {item.name}
          </h2>
          {item.company ? <p className="text-muted">{item.company}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-muted">
            {`SPIN · ${stageLabel(item.spin_stage)}`}
          </span>
          <StatusBadge status={item.status} />
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor={`msg-${item.slug}`} className="label">
          Mensagem
        </label>
        <textarea
          id={`msg-${item.slug}`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={readOnly}
          disabled={pending}
          rows={6}
          className="field leading-relaxed"
          aria-describedby={`count-${item.slug}`}
        />
        <p
          id={`count-${item.slug}`}
          className={`mt-1 text-sm ${over ? "font-semibold text-danger" : "text-muted"}`}
        >
          {`${text.length} / ${MESSAGE_LIMIT} caracteres`}
          {over ? " · acima do limite recomendado" : ""}
          {edited && !readOnly ? " · editada" : ""}
        </p>
      </div>

      <dl className="mt-4 grid gap-3 text-sm">
        <div>
          <dt className="eyebrow">Fonte</dt>
          <dd>
            <Source url={item.source_url} />
          </dd>
        </div>
        <div>
          <dt className="eyebrow">Justificativa SPIN</dt>
          <dd>{item.rationale}</dd>
        </div>
      </dl>

      {readOnly ? (
        <p className="mt-4 text-sm text-muted">
          {item.status === "sent"
            ? "Já enviado: somente leitura."
            : "Este lead pediu para sair: somente leitura."}
        </p>
      ) : (
        <div className="mt-5 border-t border-line pt-4">
          {discarding ? (
            <div className="flex flex-col gap-3">
              <div>
                <label htmlFor={`reason-${item.slug}`} className="label">
                  Motivo do descarte (opcional)
                </label>
                <input
                  id={`reason-${item.slug}`}
                  type="text"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={pending}
                  maxLength={500}
                  className="field"
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="btn"
                  disabled={pending}
                  onClick={() => run(() => rejectItem(date, item.slug, reason))}
                >
                  {pending ? "Descartando…" : "Confirmar descarte"}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={pending}
                  onClick={() => setDiscarding(false)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending || text.trim() === ""}
                onClick={() => run(() => approveItem(date, item.slug, text))}
              >
                {pending ? "Salvando…" : approveLabel}
              </button>
              {item.status === "rejected" ? null : (
                <button
                  type="button"
                  className="btn"
                  disabled={pending}
                  onClick={() => setDiscarding(true)}
                >
                  Descartar
                </button>
              )}
            </div>
          )}
          {error ? (
            <p role="alert" className="mt-3 text-danger">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </article>
  );
}

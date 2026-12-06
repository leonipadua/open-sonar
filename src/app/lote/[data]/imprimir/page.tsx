import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { collectBatch, countBatch } from "@/core/action";
import { formatBatchDate, safeHref, STAGE_LABELS } from "../../../_lib/format";
import { isBatchDate } from "../../batch-date";
import { PrintTrigger } from "../../print-trigger";
import { CountsLine, STATUS_LABELS } from "../../status";

export const metadata: Metadata = { title: "Lote para impressão" };

type Props = { params: Promise<{ data: string }> };

export default function PrintPage({ params }: Props) {
  return (
    <Suspense fallback={<p role="status">Preparando o documento…</p>}>
      <Printable params={params} />
    </Suspense>
  );
}

function stageLabel(stage: string): string {
  return stage in STAGE_LABELS ? STAGE_LABELS[stage as keyof typeof STAGE_LABELS] : stage;
}

async function Printable({ params }: Props) {
  await connection();
  const { data: date } = await params;
  if (!isBatchDate(date)) notFound();
  const view = collectBatch(date);
  const counts = countBatch(view);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
        <p className="text-muted">
          A janela de impressão abre sozinha. Escolha “Salvar como PDF” como destino.
        </p>
        <PrintTrigger />
      </div>
      <header className="mb-6 border-b border-line-strong pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {`Follow-ups de ${formatBatchDate(date)}`}
        </h1>
        <div className="mt-2">
          <CountsLine counts={counts} />
        </div>
        <p className="mt-2 text-sm text-muted">
          Nada foi enviado. Este documento é só uma cópia para revisão.
        </p>
      </header>
      {view.items.length === 0 ? <p>Nenhum follow-up neste lote.</p> : null}
      {view.items.map((item) => {
        const href = item.source_url ? safeHref(item.source_url) : null;
        return (
          <section key={item.slug} className="print-block mb-6 border-b border-line pb-6">
            <h2 className="text-lg font-semibold">
              {item.company ? `${item.name} (${item.company})` : item.name}
            </h2>
            <p className="text-sm text-muted">
              {`${STATUS_LABELS[item.status]} · SPIN ${stageLabel(item.spin_stage)}`}
              {item.phone ? ` · ${item.phone}` : ""}
            </p>
            <blockquote className="my-3 whitespace-pre-wrap border-l-2 border-line-strong pl-3">
              {item.message}
            </blockquote>
            <p className="text-sm">
              <span className="font-semibold">Fonte: </span>
              {item.source_url ? (
                <span className="break-all">{href ?? item.source_url}</span>
              ) : (
                "sem fonte externa — ângulo do DNA"
              )}
            </p>
            <p className="mt-1 text-sm">
              <span className="font-semibold">Justificativa SPIN: </span>
              {item.rationale}
            </p>
          </section>
        );
      })}
    </div>
  );
}

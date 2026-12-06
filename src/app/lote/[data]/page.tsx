import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { collectBatch, countBatch } from "@/core/action";
import { Callout, EmptyState, LoadingBlock, PageHeader } from "../../_components/ui";
import { formatBatchDate } from "../../_lib/format";
import { ApproveAll } from "../approve-all";
import { isBatchDate } from "../batch-date";
import { ReviewCard } from "../review-card";
import { CountsLine, NOT_SENT_NOTE } from "../status";

export const metadata: Metadata = { title: "Revisão do lote" };

type Props = { params: Promise<{ data: string }> };

export default function BatchReviewPage({ params }: Props) {
  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/lote">← Voltar para Lotes</Link>
      </p>
      <Suspense fallback={<LoadingBlock label="Carregando o lote…" />}>
        <Review params={params} />
      </Suspense>
    </>
  );
}

async function Review({ params }: Props) {
  await connection();
  const { data: date } = await params;
  if (!isBatchDate(date)) notFound();
  const view = collectBatch(date);
  const counts = countBatch(view);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Lote de ${formatBatchDate(date)}`}
        description={`${view.items.length} follow-up(s) para revisar.`}
        actions={
          view.items.length > 0 ? (
            <Link href={`/lote/${date}/imprimir`} target="_blank" className="btn">
              Exportar PDF
            </Link>
          ) : undefined
        }
      />
      <CountsLine counts={counts} />
      <Callout tone="warn" title="Aprovar não envia">
        <p>{NOT_SENT_NOTE}</p>
      </Callout>
      {view.items.length === 0 ? (
        <EmptyState title="Este lote está vazio">
          Nenhum follow-up foi rascunhado para esta data.
        </EmptyState>
      ) : (
        <>
          <ApproveAll date={date} pendingCount={counts.pending} />
          <div className="flex flex-col gap-4">
            {view.items.map((item) => (
              <ReviewCard
                key={`${item.slug}-${item.status}-${item.message}`}
                date={date}
                item={item}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

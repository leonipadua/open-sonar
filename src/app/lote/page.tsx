import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { collectBatch, countBatch, listBatches } from "@/core/action";
import { EmptyState, LoadingBlock, PageHeader } from "../_components/ui";
import { formatBatchDate } from "../_lib/format";
import { CountsLine } from "./status";

export const metadata: Metadata = { title: "Lotes" };

const EMPTY = "Rode o sonar no seu agente ou use Gerar follow-ups para criar o primeiro lote.";

export default function BatchesPage() {
  return (
    <>
      <PageHeader
        title="Lotes"
        description="Os follow-ups preparados pelo agente, para você revisar antes de qualquer envio."
      />
      <Suspense fallback={<LoadingBlock label="Carregando os lotes…" />}>
        <Batches />
      </Suspense>
    </>
  );
}

async function Batches() {
  await connection();
  const dates = listBatches();
  if (dates.length === 0) {
    return <EmptyState title="Nenhum lote ainda">{EMPTY}</EmptyState>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {dates.map((date) => {
        const counts = countBatch(collectBatch(date));
        return (
          <li key={date}>
            <Link
              href={`/lote/${date}`}
              className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-ink no-underline hover:border-line-strong hover:text-ink"
            >
              <span className="font-semibold">{formatBatchDate(date)}</span>
              <CountsLine counts={counts} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

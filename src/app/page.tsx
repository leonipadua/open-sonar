import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { readDna } from "@/core/action";
import { Callout, EmptyState, LoadingBlock, PageHeader } from "./_components/ui";
import { loadOverview } from "./_lib/data";
import type { LeadRow } from "./_lib/data";
import { formatBatchDate, formatDate } from "./_lib/format";

export default function Home() {
  return (
    <>
      <PageHeader
        title="Início"
        description="O que pede a sua atenção hoje no relacionamento com os seus leads."
        actions={
          <Link href="/gerar" className="btn btn-primary">
            Gerar follow-ups
          </Link>
        }
      />
      <Suspense fallback={<LoadingBlock label="Carregando o painel…" />}>
        <Overview />
      </Suspense>
    </>
  );
}

async function Overview() {
  await connection();
  const overview = loadOverview();
  const hasDna = readDna() !== null;

  return (
    <div className="flex flex-col gap-6">
      {hasDna ? null : (
        <Callout tone="warn" title="Configure sua empresa">
          <p>
            Ainda não existe o <code>company_dna.md</code>, e o agente precisa dele para escrever.
          </p>
          <p className="mt-1">
            Rode a skill <code>sonar-setup</code> (ou <code>sonar-dna</code>) no seu agente.
          </p>
          <p className="mt-1">
            Ou <Link href="/dna">comece por um modelo</Link> na página do DNA da empresa.
          </p>
        </Callout>
      )}

      {overview.total === 0 ? (
        <EmptyState
          title="Nenhum lead por aqui ainda"
          action={
            <Link href="/leads" className="btn btn-primary">
              Importar leads
            </Link>
          }
        >
          Envie uma planilha ou um arquivo com os seus contatos para começar.
        </EmptyState>
      ) : (
        <>
          <dl className="grid gap-4 sm:grid-cols-3">
            <Stat label="Para hoje ou atrasados" value={overview.dueToday.length} />
            <Stat label="Nos próximos 7 dias" value={overview.nextWeek.length} />
            <Stat label="Leads no total" value={overview.total} href="/leads" />
          </dl>
          <div className="grid gap-6 lg:grid-cols-2">
            <FollowupList
              title="Follow-ups de hoje e atrasados"
              empty="Nenhum follow-up pendente. Bom momento para pesquisar novos leads."
              rows={overview.dueToday}
            />
            <FollowupList
              title="Próximos 7 dias"
              empty="Nada agendado para a próxima semana."
              rows={overview.nextWeek}
            />
          </div>
        </>
      )}

      <section aria-labelledby="ultimo-lote" className="card px-5 py-4">
        <h2 id="ultimo-lote" className="eyebrow">
          Último lote
        </h2>
        {overview.lastBatch ? (
          <p className="mt-1">
            <span className="font-semibold">{formatBatchDate(overview.lastBatch.date)}</span>
            <span className="ml-2 font-mono text-sm text-muted">{overview.lastBatch.file}</span>
          </p>
        ) : (
          <p className="mt-1 text-muted">
            Nenhum lote gerado ainda. O agente prepara o lote para você.
          </p>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  return (
    <div className="card px-5 py-4">
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tabular-nums">
        {href ? (
          <Link href={href} className="text-ink no-underline hover:text-accent">
            {value}
          </Link>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function FollowupList({ title, empty, rows }: { title: string; empty: string; rows: LeadRow[] }) {
  return (
    <section className="card px-5 py-4">
      <h2 className="font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-muted">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {rows.map(({ lead }) => {
            const company = lead.company ? ` · ${lead.company}` : "";
            return (
              <li key={lead.slug} className="flex items-baseline justify-between gap-4 py-2">
                <Link href={`/leads/${lead.slug}`} className="font-medium">
                  {lead.name}
                  <span className="font-normal text-muted">{company}</span>
                </Link>
                <time dateTime={lead.next_followup_at} className="shrink-0 text-sm text-muted">
                  {lead.next_followup_at ? formatDate(lead.next_followup_at) : ""}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

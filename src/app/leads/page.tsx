import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState, LoadingBlock, PageHeader } from "../_components/ui";
import { loadLeadRows } from "../_lib/data";
import type { LeadRow } from "../_lib/data";
import { EVENT_LABELS, formatDate, STAGE_LABELS } from "../_lib/format";
import { UploadFlow } from "./upload-flow";

export const metadata: Metadata = { title: "Leads" };

export default function LeadsPage() {
  return (
    <>
      <PageHeader title="Leads" description="Importe contatos e acompanhe cada conversa." />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="importar" className="card px-5 py-5">
          <h2 id="importar" className="mb-3 font-semibold">
            Importar leads
          </h2>
          <UploadFlow />
        </section>
        <Suspense fallback={<LoadingBlock label="Carregando os leads…" />}>
          <LeadTable />
        </Suspense>
      </div>
    </>
  );
}

const th = "px-4 py-2.5 font-semibold";

function followupLabel({ lead, optedOut }: LeadRow): string {
  if (optedOut) return "Pediu para sair";
  return lead.next_followup_at ? formatDate(lead.next_followup_at) : "—";
}

function lastEventLabel({ lastEvent }: LeadRow): string {
  if (!lastEvent) return "—";
  return `${EVENT_LABELS[lastEvent.type]} · ${formatDate(lastEvent.at)}`;
}

async function LeadTable() {
  await connection();
  const rows = loadLeadRows();
  if (rows.length === 0) {
    return (
      <EmptyState title="Nenhum lead ainda">
        Envie uma planilha acima. Cada linha vira um lead com histórico próprio.
      </EmptyState>
    );
  }
  return (
    <section aria-labelledby="lista">
      <h2 id="lista" className="mb-3 font-semibold">
        {rows.length} lead(s)
      </h2>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <caption className="sr-only">Leads do workspace</caption>
          <thead className="border-b border-line bg-sunken text-muted">
            <tr>
              <th scope="col" className={th}>
                Nome
              </th>
              <th scope="col" className={th}>
                Empresa
              </th>
              <th scope="col" className={th}>
                Telefone
              </th>
              <th scope="col" className={th}>
                Etapa
              </th>
              <th scope="col" className={th}>
                Próximo follow-up
              </th>
              <th scope="col" className={th}>
                Último evento
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => {
              const { lead } = row;
              return (
                <tr key={lead.slug}>
                  <th scope="row" className="px-4 py-2.5 font-medium">
                    <Link href={`/leads/${lead.slug}`}>{lead.name}</Link>
                  </th>
                  <td className="px-4 py-2.5">{lead.company ?? "—"}</td>
                  <td className="px-4 py-2.5 tabular-nums">{lead.phone ?? "—"}</td>
                  <td className="px-4 py-2.5">{lead.stage ? STAGE_LABELS[lead.stage] : "—"}</td>
                  <td className="px-4 py-2.5">{followupLabel(row)}</td>
                  <td className="px-4 py-2.5">{lastEventLabel(row)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

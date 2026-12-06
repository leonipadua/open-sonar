import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { readHistory, readLead } from "@/core/context";
import type { HistoryEvent, Lead } from "@/core/context";
import { Callout, LoadingBlock } from "../../_components/ui";
import {
  CHANNEL_LABELS,
  EVENT_LABELS,
  formatDate,
  formatDateTime,
  safeHref,
  STAGE_LABELS,
} from "../../_lib/format";

export const metadata: Metadata = { title: "Lead" };

const EMPTY_HISTORY =
  "Nenhum evento ainda. Pesquisas, rascunhos e envios aparecem aqui, do mais recente ao mais antigo.";

export default function LeadPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/leads">← Voltar para Leads</Link>
      </p>
      <Suspense fallback={<LoadingBlock label="Carregando o lead…" />}>
        <LeadDetail params={params} />
      </Suspense>
    </>
  );
}

function load(slug: string): { lead: Lead; events: HistoryEvent[] } | null {
  try {
    const lead = readLead(slug);
    const events = readHistory(slug).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return { lead, events };
  } catch {
    // Invalid slug (path guard) or lead not found.
    return null;
  }
}

async function LeadDetail({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const data = load(slug);
  if (!data) notFound();
  const { lead, events } = data;
  const optedOut = events.some((event) => event.type === "opted_out");

  const fields: [string, string | undefined][] = [
    ["Telefone", lead.phone],
    ["E-mail", lead.email],
    ["Empresa", lead.company],
    ["Cargo", lead.role],
    ["Origem", lead.source],
    ["Etapa", lead.stage ? STAGE_LABELS[lead.stage] : undefined],
    ["Próximo follow-up", lead.next_followup_at ? formatDate(lead.next_followup_at) : undefined],
    ["Criado em", formatDate(lead.created_at)],
  ];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{lead.name}</h1>
        {lead.company ? <p className="mt-1 text-muted">{lead.company}</p> : null}
      </div>

      {optedOut ? (
        <Callout tone="danger" title="Este lead pediu para sair">
          Não envie novas mensagens.
        </Callout>
      ) : null}

      <section aria-labelledby="perfil" className="card px-5 py-4">
        <h2 id="perfil" className="mb-3 font-semibold">
          Perfil
        </h2>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="eyebrow">{label}</dt>
              <dd>{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
        {lead.notes ? (
          <div className="mt-4 border-t border-line pt-3">
            <p className="eyebrow">Observações</p>
            <p className="mt-1 whitespace-pre-wrap">{lead.notes}</p>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="historico">
        <h2 id="historico" className="mb-3 font-semibold">
          Histórico
        </h2>
        {events.length === 0 ? (
          <p className="text-muted">{EMPTY_HISTORY}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {events.map((event, i) => (
              <li key={`${event.at}-${i}`} className="card px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{EVENT_LABELS[event.type]}</p>
                  <time dateTime={event.at} className="text-sm text-muted">
                    {formatDateTime(event.at)}
                  </time>
                </div>
                <EventDetails event={event} />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function ExternalLink({ url, children }: { url: string; children: React.ReactNode }) {
  const href = safeHref(url);
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );
}

function Message({ text }: { text: string }) {
  return (
    <blockquote className="mt-2 whitespace-pre-wrap border-l-2 border-line-strong pl-3">
      {text}
    </blockquote>
  );
}

function SourceLine({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <p className="mt-1 text-sm">
      Fonte: <ExternalLink url={url}>{url}</ExternalLink>
    </p>
  );
}

function EventDetails({ event }: { event: HistoryEvent }) {
  switch (event.type) {
    case "researched": {
      const percent = Math.round(event.relevance * 100);
      const date = event.published_at ? ` · publicado em ${formatDate(event.published_at)}` : "";
      const meta = `Relevância ${percent}%${date}`;
      return (
        <div className="mt-1">
          <p>
            <ExternalLink url={event.url}>{event.title || event.url}</ExternalLink>
          </p>
          <p className="mt-1 text-muted">{event.summary}</p>
          <p className="mt-1 text-sm text-muted">{meta}</p>
        </div>
      );
    }
    case "drafted": {
      const stage = STAGE_LABELS[event.spin_stage];
      return (
        <div className="mt-1">
          <p className="text-sm text-muted">{`Etapa SPIN: ${stage} · lote ${event.batch}`}</p>
          <Message text={event.message} />
          {event.rationale ? <p className="mt-2 text-muted">Motivo: {event.rationale}</p> : null}
          <SourceLine url={event.source_url} />
        </div>
      );
    }
    case "approved":
      return (
        <div className="mt-1">
          <p className="text-sm text-muted">{`Lote ${event.batch}`}</p>
          <Message text={event.message} />
        </div>
      );
    case "rejected": {
      const reason = event.reason ? ` · ${event.reason}` : "";
      return <p className="mt-1 text-muted">{`Lote ${event.batch}${reason}`}</p>;
    }
    case "sent": {
      const channel = CHANNEL_LABELS[event.channel] ?? event.channel;
      return (
        <div className="mt-1">
          <p className="text-sm text-muted">{`Canal: ${channel}`}</p>
          <Message text={event.message} />
          <SourceLine url={event.source_url} />
        </div>
      );
    }
    case "send_failed": {
      const channel = CHANNEL_LABELS[event.channel] ?? event.channel;
      return <p className="mt-1 text-muted">{`Canal: ${channel} · ${event.error}`}</p>;
    }
    case "replied":
      return <p className="mt-1">{event.summary}</p>;
    case "opted_out":
      return event.reason ? <p className="mt-1 text-muted">{event.reason}</p> : null;
  }
}

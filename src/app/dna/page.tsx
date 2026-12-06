import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { listDnaTemplates, readDna } from "@/core/action";
import { checkDna, DNA_SECTIONS } from "@/core/context";
import { Callout, EmptyState, LoadingBlock, PageHeader } from "../_components/ui";
import { DnaEditor } from "./dna-editor";
import { Markdown } from "./markdown";
import { TemplatePicker } from "./template-picker";

export const metadata: Metadata = { title: "DNA da empresa" };

export default function DnaPage() {
  return (
    <>
      <PageHeader
        title="DNA da empresa"
        description="O que o agente sabe sobre o seu negócio: oferta, público, tom de voz e limites."
      />
      <Suspense fallback={<LoadingBlock label="Carregando o DNA…" />}>
        <Dna />
      </Suspense>
    </>
  );
}

const EMPTY_DNA =
  "Sem o DNA o agente não sabe o que vender. No agente, rode a skill sonar-dna, ou use as opções abaixo.";
const TEMPLATE_HELP =
  "Copia o modelo para o workspace. Depois troque os trechos entre chaves duplas pelos seus dados.";
const SKELETON = DNA_SECTIONS.map((section) => `## ${section.heading}\n\n`).join("");

async function Dna() {
  await connection();
  const markdown = readDna();
  if (markdown === null) return <Empty />;
  const { missing } = checkDna(markdown);

  return (
    <div className="flex flex-col gap-6">
      {missing.length === 0 ? (
        <Callout tone="ok" title="Todas as seções obrigatórias estão presentes." />
      ) : (
        <Callout tone="warn" title={`Faltam ${missing.length} seção(ões) no arquivo salvo`}>
          <ul className="list-disc pl-5">
            {missing.map((heading) => (
              <li key={heading}>{heading}</li>
            ))}
          </ul>
        </Callout>
      )}
      <DnaEditor initial={markdown}>
        <Markdown source={markdown} />
      </DnaEditor>
    </div>
  );
}

function Empty() {
  const templates = listDnaTemplates();
  return (
    <div className="flex flex-col gap-8">
      <EmptyState title="Você ainda não configurou a sua empresa">{EMPTY_DNA}</EmptyState>
      {templates.length > 0 ? (
        <section aria-labelledby="modelo" className="card px-5 py-5">
          <h2 id="modelo" className="font-semibold">
            Começar de um modelo
          </h2>
          <p className="mb-4 mt-1 text-muted">{TEMPLATE_HELP}</p>
          <TemplatePicker templates={templates} />
        </section>
      ) : null}
      <section aria-labelledby="zero" className="card px-5 py-5">
        <h2 id="zero" className="mb-3 font-semibold">
          Ou escrever do zero
        </h2>
        <DnaEditor initial={SKELETON}>
          <p className="text-muted">Abra o editor para preencher as seções.</p>
        </DnaEditor>
      </section>
    </div>
  );
}

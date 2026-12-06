import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { currentRun, detectAgents } from "@/core/action/agent-run";
import { readConfig } from "@/core/context";
import { Callout, LoadingBlock, PageHeader } from "../_components/ui";
import { RunPanel } from "./run-panel";

export const metadata: Metadata = { title: "Gerar follow-ups" };

const AGENT_NAME = { claude: "Claude Code", codex: "Codex" } as const;

export default function GerarPage() {
  return (
    <>
      <PageHeader
        title="Gerar follow-ups"
        description="Roda o seu agente para preparar o lote de hoje. Ele pesquisa e escreve os rascunhos; você revisa e aprova."
      />
      <Suspense fallback={<LoadingBlock label="Procurando o seu agente…" />}>
        <Gerar />
      </Suspense>
    </>
  );
}

async function Gerar() {
  await connection();
  const configured = readConfig().agent;
  const found = await detectAgents();
  const installed = (["claude", "codex"] as const).filter((name) => found[name]);
  const agent = configured !== "other" && found[configured] ? configured : (installed[0] ?? null);
  const running = currentRun();

  return (
    <div className="flex flex-col gap-6">
      <Callout tone="ok" title="Nada é enviado por aqui">
        <p>
          Gerar follow-ups só prepara rascunhos no lote de hoje. Nenhuma mensagem sai antes da sua
          aprovação.
        </p>
      </Callout>

      <section aria-labelledby="agente" className="card px-5 py-4">
        <h2 id="agente" className="eyebrow">
          Agente
        </h2>
        <p className="mt-1">
          {agent ? (
            <>
              Vai rodar o <span className="font-semibold">{AGENT_NAME[agent]}</span>
              {agent !== configured ? " (o agente configurado não está instalado)" : ""}.
            </>
          ) : (
            "Nenhum agente compatível encontrado."
          )}
        </p>
        <ul className="mt-2 text-sm text-muted">
          <li>Claude Code: {found.claude ? "instalado" : "não encontrado"}</li>
          <li>Codex: {found.codex ? "instalado" : "não encontrado"}</li>
        </ul>
        {configured === "other" ? (
          <p className="mt-2 text-sm text-muted">
            Seu config.json usa outro agente. A interface só executa Claude Code ou Codex.
          </p>
        ) : null}
      </section>

      {agent ? (
        <RunPanel
          agent={agent}
          initialRun={running ? { id: running.id, startedAt: running.startedAt } : null}
        />
      ) : (
        <Callout tone="warn" title="Instale um agente para gerar por aqui">
          <p>
            Instale o{" "}
            <a href="https://docs.claude.com/en/docs/claude-code/overview">Claude Code</a> ou o{" "}
            <a href="https://developers.openai.com/codex/cli">Codex CLI</a> e recarregue esta
            página.
          </p>
          <p className="mt-1">
            Sem instalar nada, você também pode abrir o seu agente nesta pasta e pedir:{" "}
            <code>rode o sonar</code>.
          </p>
        </Callout>
      )}
    </div>
  );
}

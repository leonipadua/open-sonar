"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Status = "idle" | "starting" | "running" | "done" | "failed" | "cancelled";
type Agent = "claude" | "codex";
type StatusEvent = {
  status: "running" | "done" | "failed" | "cancelled";
  exitCode: number | null;
  startedAt: number;
  endedAt: number | null;
};

const MAX_LINES = 2000;
const AGENT_NAME: Record<Agent, string> = { claude: "Claude Code", codex: "Codex" };

type Handlers = { onLines: (batch: string[]) => void; onStatus: (event: StatusEvent) => void };

/** Follows the run over SSE; on a dropped connection it resumes from the last received line. */
function openStream(id: string, handlers: Handlers): () => void {
  let source: EventSource | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let received = 0;
  let stopped = false;

  const open = () => {
    const current = new EventSource(`/api/agent-run/${id}/stream?from=${received}`);
    source = current;
    current.addEventListener("lines", (event) => {
      const batch: string[] = JSON.parse((event as MessageEvent<string>).data);
      received += batch.length;
      handlers.onLines(batch);
    });
    current.addEventListener("status", (event) => {
      const payload: StatusEvent = JSON.parse((event as MessageEvent<string>).data);
      handlers.onStatus(payload);
      if (payload.status !== "running") {
        stopped = true;
        current.close();
      }
    });
    current.onerror = () => {
      current.close();
      if (!stopped) timer = setTimeout(open, 1000);
    };
  };
  open();

  return () => {
    stopped = true;
    clearTimeout(timer);
    source?.close();
  };
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}

function todayLocal(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${String(now.getDate()).padStart(2, "0")}`;
}

const STATUS_LABEL: Record<Status, string> = {
  idle: "Pronto para começar",
  starting: "Iniciando…",
  running: "Em execução",
  done: "Concluído",
  failed: "Terminou com erro",
  cancelled: "Cancelado",
};

type View = {
  status: Status;
  startedAt: number | null;
  endedAt: number | null;
  exitCode: number | null;
};

function streamHandlers(
  setLines: (update: (prev: string[]) => string[]) => void,
  setView: (update: (prev: View) => View) => void,
): Handlers {
  return {
    onLines: (batch) => setLines((prev) => [...prev, ...batch].slice(-MAX_LINES)),
    onStatus: (event) => setView(() => ({ ...event })),
  };
}

export function RunPanel({
  agent,
  initialRun,
}: {
  agent: Agent;
  initialRun: { id: string; startedAt: number } | null;
}) {
  const [view, setView] = useState<View>({
    status: initialRun ? "running" : "idle",
    startedAt: initialRun?.startedAt ?? null,
    endedAt: null,
    exitCode: null,
  });
  const [runId, setRunId] = useState<string | null>(initialRun?.id ?? null);
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const closeStream = useRef<(() => void) | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const { status, startedAt, endedAt, exitCode } = view;

  useEffect(() => {
    if (initialRun) {
      closeStream.current = openStream(initialRun.id, streamHandlers(setLines, setView));
    }
    return () => closeStream.current?.();
  }, [initialRun]);

  useEffect(() => {
    if (status !== "running") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => {
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lines]);

  async function start() {
    setError(null);
    setView({ status: "starting", startedAt: null, endedAt: null, exitCode: null });
    setLines([]);
    try {
      const response = await fetch("/api/agent-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent }),
      });
      const data: { id: string; startedAt: number; error?: string } = await response.json();
      if (!response.ok) {
        setView({ status: "idle", startedAt: null, endedAt: null, exitCode: null });
        setError(data.error ?? "Não foi possível iniciar.");
        return;
      }
      setRunId(data.id);
      setView({ status: "running", startedAt: data.startedAt, endedAt: null, exitCode: null });
      closeStream.current?.();
      closeStream.current = openStream(data.id, streamHandlers(setLines, setView));
    } catch {
      setView({ status: "idle", startedAt: null, endedAt: null, exitCode: null });
      setError("Não foi possível falar com o servidor local.");
    }
  }

  async function cancel() {
    if (!runId) return;
    const response = await fetch(`/api/agent-run/${runId}/cancel`, { method: "POST" });
    if (!response.ok) {
      const data: { error?: string } = await response.json().catch(() => ({}));
      setError(data.error ?? "Não foi possível cancelar.");
    }
  }

  const running = status === "running" || status === "starting";
  const finishedAt = endedAt ?? now ?? startedAt;
  const elapsed = startedAt !== null && finishedAt !== null ? finishedAt - startedAt : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={running} onClick={start}>
          {running ? "Gerando…" : `Gerar com ${AGENT_NAME[agent]}`}
        </button>
        {status === "running" ? (
          <button type="button" className="btn" onClick={cancel}>
            Cancelar
          </button>
        ) : null}
        <p className="text-sm text-muted" role="status">
          <span className="font-semibold text-ink">{STATUS_LABEL[status]}</span>
          {startedAt !== null ? (
            <span className="ml-2 tabular-nums">Tempo: {formatElapsed(elapsed)}</span>
          ) : null}
          {status === "failed" && exitCode !== null ? (
            <span className="ml-2">(código {exitCode})</span>
          ) : null}
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Log do agente"
        tabIndex={0}
        className="card h-96 overflow-auto bg-sunken px-4 py-3 font-mono text-sm leading-relaxed whitespace-pre-wrap"
      >
        {lines.length === 0 ? (
          <span className="text-muted">A saída do agente aparece aqui, ao vivo.</span>
        ) : (
          lines.map((line, index) => <div key={index}>{line || "\u00a0"}</div>)
        )}
      </div>

      {status === "done" ? (
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/lote/${todayLocal()}`} className="btn btn-primary">
            Revisar lote
          </Link>
          <span className="text-sm text-muted">Nada foi enviado. Você aprova cada mensagem.</span>
        </div>
      ) : null}
    </div>
  );
}

import { getRun, onRunChange, readLines } from "@/core/action/agent-run";
import type { AgentRun } from "@/core/action/agent-run";
import { rejectNonLocal } from "../../_local";

const HEARTBEAT_MS = 15000;

function statusPayload(run: AgentRun) {
  return {
    status: run.status,
    exitCode: run.exitCode,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
  };
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = rejectNonLocal(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const run = getRun(id);
  if (!run) return Response.json({ error: "Execução não encontrada." }, { status: 404 });

  const from = Number(new URL(request.url).searchParams.get("from") ?? 0);
  const encoder = new TextEncoder();
  let cleanup = () => {};
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let next = Number.isFinite(from) && from > 0 ? from : 0;
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        cleanup();
        try {
          controller.close();
        } catch {
          // The client already went away.
        }
      };
      const flush = () => {
        if (closed) return;
        const batch = readLines(run, next);
        next = batch.next;
        if (batch.lines.length > 0) send("lines", batch.lines);
        send("status", statusPayload(run));
        if (run.status !== "running") close();
      };

      const unsubscribe = onRunChange(id, flush);
      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(encoder.encode(": ping\n\n"));
      }, HEARTBEAT_MS);
      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };
      request.signal.addEventListener("abort", close);
      flush();
    },
    cancel() {
      closed = true;
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

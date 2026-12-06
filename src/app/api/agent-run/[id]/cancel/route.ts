import { cancelRun, getRun } from "@/core/action/agent-run";
import { rejectNonLocal } from "../../_local";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = rejectNonLocal(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const run = getRun(id);
  if (!run) return Response.json({ error: "Execução não encontrada." }, { status: 404 });
  if (!cancelRun(id)) {
    return Response.json({ error: "A execução já terminou." }, { status: 409 });
  }
  return Response.json({ id, status: run.status });
}

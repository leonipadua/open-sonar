import { currentRun, detectAgents, startAgentRun } from "@/core/action/agent-run";
import { readConfig } from "@/core/context";
import { rejectNonLocal } from "./_local";

const AGENTS = ["claude", "codex", "other"] as const;
type AgentChoice = (typeof AGENTS)[number];

function parseAgent(body: unknown): AgentChoice | undefined | null {
  if (typeof body !== "object" || body === null || !("agent" in body)) return undefined;
  const agent = body.agent;
  if (agent === undefined) return undefined;
  return AGENTS.find((candidate) => candidate === agent) ?? null;
}

export async function POST(request: Request) {
  const denied = rejectNonLocal(request);
  if (denied) return denied;

  const body: unknown = await request.json().catch(() => null);
  const requested = parseAgent(body);
  if (requested === null) {
    return Response.json({ error: "Agente inválido." }, { status: 400 });
  }
  let agent: AgentChoice;
  try {
    agent = requested ?? readConfig().agent;
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 500 });
  }
  if (agent === "other") {
    const error = "A interface só executa Claude Code ou Codex. Peça ao agente: rode o sonar.";
    return Response.json({ error }, { status: 409 });
  }

  const running = currentRun();
  if (!running) {
    const installed = await detectAgents();
    if (!installed[agent]) {
      return Response.json({ error: `O comando ${agent} não foi encontrado.` }, { status: 409 });
    }
  }
  const run = startAgentRun({ agent, repoDir: process.cwd() });
  return Response.json({
    id: run.id,
    agent: run.agent,
    status: run.status,
    startedAt: run.startedAt,
  });
}

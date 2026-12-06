import { execFile, spawn } from "node:child_process";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { workspaceRoot } from "../context/paths.ts";
import { agentCommand } from "./schedule.ts";
import type { Agent, Runner } from "./schedule.ts";

export type RunStatus = "running" | "done" | "failed" | "cancelled";

export type AgentRun = {
  id: string;
  agent: Agent;
  status: RunStatus;
  /** The last lines of output (capped). `dropped` counts the ones that fell off the front. */
  lines: string[];
  dropped: number;
  startedAt: number;
  endedAt: number | null;
  exitCode: number | null;
  logFile: string | null;
};

export type SpawnImpl = (command: string, args: string[], options: SpawnOptions) => ChildProcess;

export type StartOptions = {
  agent: Agent;
  repoDir: string;
  spawnImpl?: SpawnImpl;
  /** Overrides how the process tree is killed (tests). Receives the child pid. */
  killImpl?: (pid: number) => void;
  /** Defaults to true on Windows, so `.cmd` shims resolve. */
  shell?: boolean;
  workspaceDir?: string;
};

export const MAX_LINES = 2000;
const MAX_RUNS = 10;

type Proc = { child: ChildProcess; kill: (pid: number) => void };
type Store = {
  runs: Map<string, AgentRun>;
  procs: Map<string, Proc>;
  listeners: Map<string, Set<() => void>>;
};

const STORE_KEY = Symbol.for("open-sonar.agent-runs");

/** Lives on globalThis so dev-server module reloads do not lose a running process. */
function store(): Store {
  const holder = globalThis as unknown as Record<symbol, Store | undefined>;
  let current = holder[STORE_KEY];
  if (!current) {
    current = { runs: new Map(), procs: new Map(), listeners: new Map() };
    holder[STORE_KEY] = current;
  }
  return current;
}

/** Test helper: forgets every run (does not kill anything). */
export function resetRuns(): void {
  const s = store();
  s.runs.clear();
  s.procs.clear();
  s.listeners.clear();
}

const defaultSpawn: SpawnImpl = (command, args, options) => spawn(command, args, options);

function killTree(pid: number): void {
  if (process.platform === "win32") {
    const args = ["/pid", String(pid), "/T", "/F"];
    const killer = spawn("taskkill", args, { stdio: "ignore", windowsHide: true });
    killer.on("error", () => {});
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    // The process group is already gone.
  }
}

const probeRunner: Runner = (cmd, args) =>
  new Promise((resolve) => {
    const options = { windowsHide: true, timeout: 15000, shell: process.platform === "win32" };
    execFile(cmd, args, options, (error, stdout, stderr) => {
      let code = 0;
      if (error) code = typeof error.code === "number" ? error.code : 1;
      resolve({ code, stdout, stderr });
    });
  });

/** Checks whether `claude` and `codex` are installed by asking each for its version. */
export async function detectAgents(
  runner: Runner = probeRunner,
): Promise<{ claude: boolean; codex: boolean }> {
  const probe = async (command: string): Promise<boolean> => {
    try {
      return (await runner(command, ["--version"])).code === 0;
    } catch {
      return false;
    }
  };
  const [claude, codex] = await Promise.all([probe("claude"), probe("codex")]);
  return { claude, codex };
}

function notify(id: string): void {
  for (const listener of [...(store().listeners.get(id) ?? [])]) listener();
}

/** Calls `listener` whenever the run gets new output or changes status. Returns an unsubscribe. */
export function onRunChange(id: string, listener: () => void): () => void {
  const { listeners } = store();
  const set = listeners.get(id) ?? new Set<() => void>();
  set.add(listener);
  listeners.set(id, set);
  return () => {
    set.delete(listener);
  };
}

export function getRun(id: string): AgentRun | undefined {
  return store().runs.get(id);
}

/** The run that is still going, if any. */
export function currentRun(): AgentRun | undefined {
  for (const run of store().runs.values()) {
    if (run.status === "running") return run;
  }
  return undefined;
}

/** Lines at absolute positions `from` onwards, plus the position to ask for next time. */
export function readLines(run: AgentRun, from: number): { lines: string[]; next: number } {
  const start = Math.max(from - run.dropped, 0);
  return { lines: run.lines.slice(start), next: run.dropped + run.lines.length };
}

function addLine(run: AgentRun, text: string): void {
  run.lines.push(text);
  if (run.lines.length > MAX_LINES) {
    const extra = run.lines.length - MAX_LINES;
    run.lines.splice(0, extra);
    run.dropped += extra;
  }
  if (run.logFile) {
    try {
      appendFileSync(run.logFile, `${text}\n`, "utf8");
    } catch {
      // A log that cannot be written must not stop the run.
    }
  }
  notify(run.id);
}

function openLogFile(workspaceDir?: string): string | null {
  try {
    const dir = join(workspaceRoot(workspaceDir), "logs");
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    return join(dir, `ui-run-${stamp}.log`);
  } catch {
    return null;
  }
}

function prune(s: Store): void {
  for (const [id, run] of s.runs) {
    if (s.runs.size <= MAX_RUNS) return;
    if (run.status !== "running") {
      s.runs.delete(id);
      s.listeners.delete(id);
    }
  }
}

function shellQuote(arg: string): string {
  return `"${arg.replace(/"/g, '\\"')}"`;
}

/** Starts the headless agent. Only one run at a time: while one is going, it is returned instead. */
export function startAgentRun(options: StartOptions): AgentRun {
  const existing = currentRun();
  if (existing) return existing;

  const s = store();
  const { command, args, cwd } = agentCommand(options.agent, options.repoDir);
  const shell = options.shell ?? process.platform === "win32";
  const run: AgentRun = {
    id: randomUUID(),
    agent: options.agent,
    status: "running",
    lines: [],
    dropped: 0,
    startedAt: Date.now(),
    endedAt: null,
    exitCode: null,
    logFile: openLogFile(options.workspaceDir),
  };
  s.runs.set(run.id, run);
  prune(s);

  const spawnImpl = options.spawnImpl ?? defaultSpawn;
  let child: ChildProcess;
  try {
    child = spawnImpl(command, shell ? args.map(shellQuote) : args, {
      cwd,
      env: { ...process.env, SONAR_UI_RUN: "1" },
      shell,
      detached: process.platform !== "win32",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    addLine(run, `Não foi possível iniciar o agente: ${String(error)}`);
    run.status = "failed";
    run.endedAt = Date.now();
    notify(run.id);
    return run;
  }
  s.procs.set(run.id, { child, kill: options.killImpl ?? killTree });

  const flushers: Array<() => void> = [];
  const attach = (stream: ChildProcess["stdout"]): void => {
    if (!stream) return;
    const decoder = new StringDecoder("utf8");
    let pending = "";
    stream.on("data", (chunk: Buffer | string) => {
      pending += typeof chunk === "string" ? chunk : decoder.write(chunk);
      const parts = pending.split(/\r?\n/);
      pending = parts.pop() ?? "";
      for (const part of parts) addLine(run, part);
    });
    flushers.push(() => {
      pending += decoder.end();
      if (pending !== "") addLine(run, pending);
      pending = "";
    });
  };
  attach(child.stdout);
  attach(child.stderr);

  let finished = false;
  const finish = (code: number | null): void => {
    if (finished) return;
    finished = true;
    for (const flush of flushers) flush();
    run.exitCode = code;
    run.endedAt ??= Date.now();
    if (run.status === "running") run.status = code === 0 ? "done" : "failed";
    s.procs.delete(run.id);
    notify(run.id);
  };
  child.on("error", (error) => {
    addLine(run, `Erro ao executar o agente: ${error.message}`);
    finish(null);
  });
  child.on("close", (code) => finish(code));
  return run;
}

/** Stops a running agent and its children. Returns false when there is nothing to cancel. */
export function cancelRun(id: string): boolean {
  const run = store().runs.get(id);
  if (!run || run.status !== "running") return false;
  run.status = "cancelled";
  run.endedAt = Date.now();
  addLine(run, "Execução cancelada.");
  const proc = store().procs.get(id);
  if (proc) {
    const pid = proc.child.pid;
    if (pid === undefined) proc.child.kill();
    else proc.kill(pid);
  }
  return true;
}

function hostnameOf(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isLocalHostname(hostname: string | null): boolean {
  if (hostname === null) return false;
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  );
}

/**
 * True only for requests aimed at this machine: the Host header must be localhost, 127.0.0.1,
 * [::1] or `*.localhost`, and so must the Origin when the browser sends one.
 */
export function isLocalRequest(host: string | null, origin: string | null): boolean {
  if (!host || !isLocalHostname(hostnameOf(`http://${host}`))) return false;
  if (origin === null || origin === "") return true;
  return isLocalHostname(hostnameOf(origin));
}

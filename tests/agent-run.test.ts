import { EventEmitter } from "node:events";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  cancelRun,
  currentRun,
  detectAgents,
  getRun,
  isLocalRequest,
  readLines,
  resetRuns,
  startAgentRun,
} from "../src/core/action/agent-run.ts";
import { PROMPT } from "../src/core/action/schedule.ts";
import type { Runner } from "../src/core/action/schedule.ts";

class FakeChild extends EventEmitter {
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  pid = 4242;
  killed = false;
  kill() {
    this.killed = true;
    return true;
  }
}

type SpawnCall = { command: string; args: string[]; options: SpawnOptions };

function fakeSpawn() {
  const calls: SpawnCall[] = [];
  const children: FakeChild[] = [];
  const spawnImpl = (command: string, args: string[], options: SpawnOptions) => {
    const child = new FakeChild();
    calls.push({ command, args, options });
    children.push(child);
    return child as unknown as ChildProcess;
  };
  return { calls, children, spawnImpl };
}

beforeEach(() => {
  resetRuns();
});

describe("detectAgents", () => {
  it("reports which commands answer --version", async () => {
    const asked: string[] = [];
    const runner: Runner = async (cmd, args) => {
      asked.push(`${cmd} ${args.join(" ")}`);
      return { code: cmd === "claude" ? 0 : 1, stdout: "", stderr: "" };
    };
    expect(await detectAgents(runner)).toEqual({ claude: true, codex: false });
    expect(asked.sort()).toEqual(["claude --version", "codex --version"]);
  });

  it("treats a throwing runner as not installed", async () => {
    const runner: Runner = async () => {
      throw new Error("spawn ENOENT");
    };
    expect(await detectAgents(runner)).toEqual({ claude: false, codex: false });
  });
});

describe("startAgentRun", () => {
  const workspaceDir = mkdtempSync(join(tmpdir(), "sonar-agent-run-"));
  afterAll(() => rmSync(workspaceDir, { recursive: true, force: true }));

  it("spawns the headless command with SONAR_UI_RUN and captures lines", () => {
    const { calls, children, spawnImpl } = fakeSpawn();
    const run = startAgentRun({
      agent: "claude",
      repoDir: "/repo",
      spawnImpl,
      shell: false,
      workspaceDir,
    });
    expect(calls[0].command).toBe("claude");
    expect(calls[0].args.slice(0, 2)).toEqual(["-p", PROMPT]);
    expect(calls[0].options.cwd).toBe("/repo");
    expect(calls[0].options.env?.SONAR_UI_RUN).toBe("1");
    expect(calls[0].options.env?.SONAR_SCHEDULED).toBeUndefined();

    children[0].stdout.emit("data", "primeira\nsegu");
    children[0].stdout.emit("data", "nda\r\n");
    children[0].stderr.emit("data", Buffer.from("aviso"));
    children[0].emit("close", 0);
    expect(run.lines).toEqual(["primeira", "segunda", "aviso"]);
    expect(readLines(run, 1)).toEqual({ lines: ["segunda", "aviso"], next: 3 });
  });

  it("uses codex exec for codex", () => {
    const { calls, spawnImpl } = fakeSpawn();
    startAgentRun({ agent: "codex", repoDir: "/repo", spawnImpl, shell: false, workspaceDir });
    expect(calls[0].command).toBe("codex");
    expect(calls[0].args[0]).toBe("exec");
  });

  it("is done on exit 0 and failed otherwise", () => {
    const ok = fakeSpawn();
    const first = startAgentRun({
      agent: "claude",
      repoDir: "/r",
      spawnImpl: ok.spawnImpl,
      workspaceDir,
    });
    ok.children[0].emit("close", 0);
    expect(first.status).toBe("done");
    expect(first.exitCode).toBe(0);
    expect(currentRun()).toBeUndefined();

    const bad = fakeSpawn();
    const second = startAgentRun({
      agent: "claude",
      repoDir: "/r",
      spawnImpl: bad.spawnImpl,
      workspaceDir,
    });
    bad.children[0].emit("close", 2);
    expect(second.status).toBe("failed");
    expect(second.exitCode).toBe(2);
  });

  it("returns the running run instead of starting another", () => {
    const { calls, spawnImpl } = fakeSpawn();
    const first = startAgentRun({ agent: "claude", repoDir: "/r", spawnImpl, workspaceDir });
    const second = startAgentRun({ agent: "codex", repoDir: "/r", spawnImpl, workspaceDir });
    expect(second).toBe(first);
    expect(calls).toHaveLength(1);
    expect(getRun(first.id)).toBe(first);
  });

  it("cancel kills the process tree and marks the run cancelled", () => {
    const { children, spawnImpl } = fakeSpawn();
    const killed: number[] = [];
    const run = startAgentRun({
      agent: "claude",
      repoDir: "/r",
      spawnImpl,
      killImpl: (pid) => killed.push(pid),
      workspaceDir,
    });
    expect(cancelRun(run.id)).toBe(true);
    expect(killed).toEqual([4242]);
    expect(run.status).toBe("cancelled");
    children[0].emit("close", null);
    expect(run.status).toBe("cancelled");
    expect(cancelRun(run.id)).toBe(false);
    expect(currentRun()).toBeUndefined();
  });

  it("marks a spawn error as failed", () => {
    const { children, spawnImpl } = fakeSpawn();
    const run = startAgentRun({ agent: "claude", repoDir: "/r", spawnImpl, workspaceDir });
    children[0].emit("error", new Error("spawn claude ENOENT"));
    expect(run.status).toBe("failed");
    expect(run.lines.join("\n")).toContain("ENOENT");
  });

  it("keeps only the last 2000 lines", () => {
    const { children, spawnImpl } = fakeSpawn();
    const run = startAgentRun({ agent: "claude", repoDir: "/r", spawnImpl, workspaceDir });
    const text = Array.from({ length: 2100 }, (_, i) => `linha ${i}`).join("\n");
    children[0].stdout.emit("data", `${text}\n`);
    expect(run.lines).toHaveLength(2000);
    expect(run.dropped).toBe(100);
    expect(run.lines[0]).toBe("linha 100");
    expect(readLines(run, 50).lines).toHaveLength(2000);
  });
});

describe("isLocalRequest", () => {
  it("accepts local hosts, with or without port", () => {
    for (const host of [
      "localhost",
      "localhost:3000",
      "127.0.0.1:3000",
      "[::1]:3000",
      "open-sonar.localhost",
      "open-sonar.localhost:1355",
    ]) {
      expect(isLocalRequest(host, null)).toBe(true);
    }
  });

  it("rejects other hosts", () => {
    for (const host of [
      "example.com",
      "192.168.0.10:3000",
      "localhost.evil.com",
      "evil.com:3000",
      "",
      null,
    ]) {
      expect(isLocalRequest(host, null)).toBe(false);
    }
  });

  it("checks the Origin when present", () => {
    expect(isLocalRequest("localhost:3000", "http://localhost:3000")).toBe(true);
    expect(isLocalRequest("localhost:3000", "http://app.localhost:1355")).toBe(true);
    expect(isLocalRequest("localhost:3000", "https://evil.com")).toBe(false);
    expect(isLocalRequest("localhost:3000", "null")).toBe(false);
  });
});

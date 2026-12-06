import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CRON_MARKER,
  PROMPT,
  agentCommand,
  buildPlist,
  buildRunCmd,
  buildRunSh,
  cronLine,
  installSchedule,
  parseTime,
  plistPath,
  removeSchedule,
  replaceCronLine,
  scheduleStatus,
  schtasksCreateArgs,
  schtasksDeleteArgs,
  schtasksQueryArgs,
} from "../src/core/action/schedule.ts";
import type { RunResult, Runner } from "../src/core/action/schedule.ts";

type Call = { cmd: string; args: string[]; input?: string };

function fakeRunner(responses: Record<string, Partial<RunResult>> = {}) {
  const calls: Call[] = [];
  const runner: Runner = async (cmd, args, input) => {
    calls.push({ cmd, args, input });
    return { code: 0, stdout: "", stderr: "", ...responses[`${cmd} ${args[0]}`] };
  };
  return { calls, runner };
}

describe("parseTime", () => {
  it("accepts HH:MM", () => {
    expect(parseTime("9:05")).toEqual({ hour: 9, minute: 5, text: "09:05" });
    expect(parseTime("23:59").text).toBe("23:59");
  });

  it.each(["24:00", "09:60", "9", "09:5", "abc", "", "09:00pm"])("rejects %j", (value) => {
    expect(() => parseTime(value)).toThrow(/Invalid time/);
  });
});

describe("agentCommand", () => {
  it("builds the headless Claude call", () => {
    const { command, args, cwd } = agentCommand("claude", "/repo");
    expect(command).toBe("claude");
    expect(args).toEqual([
      "-p",
      PROMPT,
      "--allowedTools",
      "Bash(npm run sonar:*)",
      "Read",
      "Write",
      "Edit",
      "Glob",
      "Grep",
      "WebSearch",
      "WebFetch",
    ]);
    expect(cwd).toBe("/repo");
  });

  it("builds the headless Codex call", () => {
    const { command, args } = agentCommand("codex", "/repo");
    expect(command).toBe("codex");
    expect(args).toEqual(["exec", "--sandbox", "workspace-write", PROMPT]);
  });

  it("the prompt forbids sending", () => {
    expect(PROMPT).toContain("Do not send any message");
  });
});

describe("wrapper scripts", () => {
  const options = { repoDir: "/home/me/open sonar", agent: "claude", logDir: "/ws/logs" } as const;

  it("run.sh recomputes, runs the agent and logs, with SONAR_SCHEDULED", () => {
    const script = buildRunSh(options);
    expect(script.startsWith("#!/bin/sh")).toBe(true);
    expect(script).toContain("cd '/home/me/open sonar'");
    expect(script).toContain("export SONAR_SCHEDULED=1");
    expect(script).toContain("npm run sonar -- cadence recompute --all");
    expect(script).toContain("'claude' '-p'");
    expect(script).toContain("schedule-$(date +%Y-%m-%d).log");
    expect(script.indexOf("recompute")).toBeLessThan(script.indexOf("'claude'"));
  });

  it("run.sh escapes single quotes", () => {
    const script = buildRunSh({ ...options, repoDir: "/it's" });
    expect(script).toContain("cd '/it'\\''s'");
  });

  it("run.cmd sets the variable and appends to the log", () => {
    const script = buildRunCmd({ ...options, agent: "codex", repoDir: "C:\\open sonar" });
    expect(script).toContain('cd /d "C:\\open sonar"');
    expect(script).toContain("set SONAR_SCHEDULED=1");
    expect(script).toContain("cadence recompute --all");
    expect(script).toContain('"codex" "exec" "--sandbox" "workspace-write"');
    expect(script).toContain("schedule-%TODAY%.log");
    expect(script).toContain("\r\n");
  });
});

describe("Windows task", () => {
  it("builds the schtasks arguments", () => {
    expect(schtasksCreateArgs("C:\\ws\\schedule\\run.cmd", "9:00")).toEqual([
      "/Create",
      "/SC",
      "DAILY",
      "/TN",
      "OpenSonar",
      "/TR",
      '"C:\\ws\\schedule\\run.cmd"',
      "/ST",
      "09:00",
      "/F",
    ]);
    expect(schtasksDeleteArgs()).toEqual(["/Delete", "/TN", "OpenSonar", "/F"]);
    expect(schtasksQueryArgs()).toEqual(["/Query", "/TN", "OpenSonar"]);
  });

  it("rejects an invalid time", () => {
    expect(() => schtasksCreateArgs("run.cmd", "25:00")).toThrow(/Invalid time/);
  });
});

describe("macOS plist", () => {
  it("contains the hour, minute and wrapper", () => {
    const xml = buildPlist("/ws/schedule/run.sh", "07:30");
    expect(xml).toContain("<string>com.opensonar.daily</string>");
    expect(xml).toContain("<string>/bin/sh</string>");
    expect(xml).toContain("<string>/ws/schedule/run.sh</string>");
    expect(xml).toContain("<key>Hour</key>\n    <integer>7</integer>");
    expect(xml).toContain("<key>Minute</key>\n    <integer>30</integer>");
  });

  it("escapes XML in the wrapper path", () => {
    expect(buildPlist("/a&b/run.sh", "09:00")).toContain("/a&amp;b/run.sh");
  });
});

describe("Linux crontab", () => {
  const line = cronLine("/ws/schedule/run.sh", "09:15");

  it("builds the line", () => {
    expect(line).toBe("15 9 * * * /bin/sh '/ws/schedule/run.sh' # open-sonar");
  });

  it("adds the line to an empty crontab", () => {
    expect(replaceCronLine("", line)).toBe(`${line}\n`);
  });

  it("keeps other lines and replaces the old open-sonar line", () => {
    const existing = `0 1 * * * backup.sh\n30 7 * * * /bin/sh /old.sh ${CRON_MARKER}\n`;
    expect(replaceCronLine(existing, line)).toBe(`0 1 * * * backup.sh\n${line}\n`);
  });

  it("removes only the open-sonar line", () => {
    const existing = `0 1 * * * backup.sh\n${line}\n`;
    expect(replaceCronLine(existing, null)).toBe("0 1 * * * backup.sh\n");
    expect(replaceCronLine(`${line}\n`, null)).toBe("");
  });
});

describe("install, status and remove with a fake runner", () => {
  let ws: string;
  let home: string;
  beforeEach(() => {
    ws = mkdtempSync(join(tmpdir(), "sonar-sched-"));
    home = mkdtempSync(join(tmpdir(), "sonar-home-"));
  });
  afterEach(() => {
    rmSync(ws, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  });

  it("Windows: writes run.cmd and calls schtasks", async () => {
    const { calls, runner } = fakeRunner();
    const result = await installSchedule({
      platform: "windows",
      repoDir: "C:\\repo",
      workspaceDir: ws,
      agent: "claude",
      time: "08:00",
      runner,
    });
    expect(result.wrapper).toBe(join(ws, "schedule", "run.cmd"));
    expect(readFileSync(result.wrapper, "utf8")).toContain("set SONAR_SCHEDULED=1");
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe("schtasks");
    expect(calls[0].args).toEqual(schtasksCreateArgs(result.wrapper, "08:00"));
    await removeSchedule({ platform: "windows", repoDir: "C:\\repo", runner });
    expect(calls[1]).toEqual({ cmd: "schtasks", args: schtasksDeleteArgs() });
    const status = await scheduleStatus({ platform: "windows", repoDir: "C:\\repo", runner });
    expect(status.installed).toBe(true);
  });

  it("macOS: writes the plist and loads it", async () => {
    const { calls, runner } = fakeRunner();
    const base = { platform: "macos", repoDir: "/repo", workspaceDir: ws, homeDir: home } as const;
    await installSchedule({ ...base, agent: "codex", time: "09:00", runner });
    const plist = plistPath(home);
    expect(readFileSync(plist, "utf8")).toContain("<integer>9</integer>");
    expect(calls.at(-1)).toEqual({ cmd: "launchctl", args: ["load", "-w", plist] });
    expect((await scheduleStatus({ ...base, runner })).installed).toBe(true);
    await removeSchedule({ ...base, runner });
    expect(calls.at(-1)).toEqual({ cmd: "launchctl", args: ["unload", "-w", plist] });
    expect(existsSync(plist)).toBe(false);
    expect((await scheduleStatus({ ...base, runner })).installed).toBe(false);
  });

  it("Linux: rewrites the crontab through stdin, keeping other lines", async () => {
    const existing = "0 1 * * * backup.sh\n5 5 * * * /old # open-sonar\n";
    const { calls, runner } = fakeRunner({ "crontab -l": { stdout: existing } });
    const base = { platform: "linux", repoDir: "/repo", workspaceDir: ws } as const;
    const result = await installSchedule({ ...base, agent: "claude", time: "10:45", runner });
    expect(result.wrapper).toBe(join(ws, "schedule", "run.sh"));
    expect(calls[0]).toEqual({ cmd: "crontab", args: ["-l"] });
    const write = calls[1];
    expect(write.cmd).toBe("crontab");
    expect(write.args).toEqual(["-"]);
    expect(write.input).toBe(`0 1 * * * backup.sh\n${cronLine(result.wrapper, "10:45")}\n`);
    const removal = fakeRunner({ "crontab -l": { stdout: write.input ?? "" } });
    await removeSchedule({ ...base, runner: removal.runner });
    expect(removal.calls[1].input).toBe("0 1 * * * backup.sh\n");
  });

  it("Linux: treats a missing crontab as empty", async () => {
    const { calls, runner } = fakeRunner({ "crontab -l": { code: 1, stderr: "no crontab" } });
    const base = { platform: "linux", repoDir: "/repo", workspaceDir: ws } as const;
    await installSchedule({ ...base, agent: "claude", time: "09:00", runner });
    expect(calls[1].input).toMatch(/^0 9 \* \* \* \/bin\/sh .* # open-sonar\n$/);
    expect(await removeSchedule({ ...base, runner: fakeRunner().runner })).toEqual([]);
  });

  it("rejects an invalid time before touching anything", async () => {
    const { calls, runner } = fakeRunner();
    await expect(
      installSchedule({
        platform: "linux",
        repoDir: "/repo",
        workspaceDir: ws,
        agent: "claude",
        time: "99:99",
        runner,
      }),
    ).rejects.toThrow(/Invalid time/);
    expect(calls).toHaveLength(0);
    expect(existsSync(join(ws, "schedule"))).toBe(false);
  });

  it("reports a failing scheduler command", async () => {
    const { runner } = fakeRunner({ "schtasks /Create": { code: 1, stderr: "denied" } });
    await expect(
      installSchedule({
        platform: "windows",
        repoDir: "C:\\repo",
        workspaceDir: ws,
        agent: "claude",
        time: "09:00",
        runner,
      }),
    ).rejects.toThrow(/denied/);
  });
});

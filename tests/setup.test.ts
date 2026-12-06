import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { configGet, configSet, parseValue } from "../scripts/commands/config.ts";
import { nodeAtLeast } from "../scripts/commands/doctor.ts";
import { missingSetup, readConfig, writeConfig } from "../src/core/context/index.ts";

const dirs: string[] = [];
function tempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), "sonar-setup-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("config defaults", () => {
  it("includes the new blocks", () => {
    const config = readConfig(tempWorkspace());
    expect(config.agent).toBe("claude");
    expect(config.sending).toEqual({
      mode: null,
      dailyLimit: 30,
      minIntervalSeconds: 45,
      maxIntervalSeconds: 120,
    });
    expect(config.cadence).toEqual({ steps: [2, 5, 12], thenEveryDays: 30 });
    expect(config.setup.completedAt).toBeUndefined();
    expect(config.research.provider).toBe("native");
  });
});

describe("writeConfig", () => {
  it("deep-merges and preserves research and unknown keys", () => {
    const ws = tempWorkspace();
    writeFileSync(
      join(ws, "config.json"),
      JSON.stringify({ research: { provider: "tavily" }, custom: { keep: true } }),
    );
    writeConfig({ sending: { mode: "playwright" } }, ws);
    writeConfig({ sending: { dailyLimit: 10 }, cadence: { steps: [1, 3] } }, ws);
    const saved = JSON.parse(readFileSync(join(ws, "config.json"), "utf8"));
    expect(saved.research.provider).toBe("tavily");
    expect(saved.research.maxSearchesPerLead).toBe(3);
    expect(saved.custom).toEqual({ keep: true });
    expect(saved.sending.mode).toBe("playwright");
    expect(saved.sending.dailyLimit).toBe(10);
    expect(saved.cadence.steps).toEqual([1, 3]);
  });

  it("creates the workspace folder when needed", () => {
    const ws = join(tempWorkspace(), "nested", "workspace");
    writeConfig({ agent: "codex" }, ws);
    expect(readConfig(ws).agent).toBe("codex");
  });

  it("rejects an invalid value and leaves the file untouched", () => {
    const ws = tempWorkspace();
    writeConfig({ agent: "codex" }, ws);
    expect(() => writeConfig({ sending: { mode: "carrier-pigeon" } }, ws)).toThrow();
    expect(readConfig(ws).sending.mode).toBeNull();
    expect(readConfig(ws).agent).toBe("codex");
  });
});

describe("missingSetup", () => {
  it("lists everything on an empty workspace and nothing once configured", () => {
    const ws = tempWorkspace();
    expect(missingSetup(readConfig(ws), ws)).toEqual(["company_dna", "sending.mode", "leads"]);

    const template = readFileSync(join(import.meta.dirname, "..", "templates", "b2b-saas.md"));
    writeFileSync(join(ws, "company_dna.md"), template);
    expect(missingSetup(readConfig(ws), ws)).toEqual(["sending.mode", "leads"]);

    writeConfig({ sending: { mode: "playwright" } }, ws);
    mkdirSync(join(ws, "leads", "maria-silva"), { recursive: true });
    writeFileSync(join(ws, "leads", "maria-silva", "profile.md"), "---\n---\n");
    expect(missingSetup(readConfig(ws), ws)).toEqual([]);
  });

  it("flags an incomplete DNA", () => {
    const ws = tempWorkspace();
    writeFileSync(join(ws, "company_dna.md"), "# DNA\n\n## Company\nx\n");
    expect(missingSetup(readConfig(ws), ws)).toContain("company_dna");
  });
});

describe("config command", () => {
  it("parses JSON values and falls back to strings", () => {
    expect(parseValue("30")).toBe(30);
    expect(parseValue("[2,5,12]")).toEqual([2, 5, 12]);
    expect(parseValue("null")).toBeNull();
    expect(parseValue("tavily")).toBe("tavily");
    expect(parseValue('"quoted"')).toBe("quoted");
  });

  it("sets and gets by dot path through the schema", () => {
    const ws = tempWorkspace();
    expect(configSet("sending.dailyLimit", "15", ws)).toBe(15);
    expect(configSet("research.provider", "tavily", ws)).toBe("tavily");
    expect(configSet("cadence.steps", "[1,4]", ws)).toEqual([1, 4]);
    expect(configGet("sending.dailyLimit", ws)).toBe(15);
    expect(configGet("nope.nothing", ws)).toBeUndefined();
    expect(() => configSet("sending.mode", "carrier-pigeon", ws)).toThrow();
    expect(() => configSet("sending.dailyLimit", "many", ws)).toThrow();
  });
});

describe("nodeAtLeast", () => {
  it("compares against 22.18", () => {
    expect(nodeAtLeast("v22.18.0")).toBe(true);
    expect(nodeAtLeast("24.1.0")).toBe(true);
    expect(nodeAtLeast("22.17.9")).toBe(false);
    expect(nodeAtLeast("20.11.0")).toBe(false);
  });
});

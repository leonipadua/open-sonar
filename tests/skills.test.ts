import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { linkSkills, TARGET_DIRS } from "../scripts/commands/link-skills.ts";

const repoRoot = join(import.meta.dirname, "..");
const skillsDir = join(repoRoot, "skills");

function frontmatter(text: string): Record<string, string> {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return {};
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].trim();
  }
  return fields;
}

describe("skills/", () => {
  const names = readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  it("has at least the sonar skill", () => {
    expect(names).toContain("sonar");
  });

  it.each(names)("%s has a valid SKILL.md frontmatter", (name) => {
    const text = readFileSync(join(skillsDir, name, "SKILL.md"), "utf8");
    const fields = frontmatter(text);
    expect(fields.name).toBe(name);
    expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(fields.description?.length).toBeGreaterThan(0);
  });
});

describe("linkSkills", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function fakeRepo(): string {
    const root = mkdtempSync(join(tmpdir(), "sonar-link-"));
    dirs.push(root);
    mkdirSync(join(root, "skills", "demo"), { recursive: true });
    const skillFile = join(root, "skills", "demo", "SKILL.md");
    writeFileSync(skillFile, "---\nname: demo\ndescription: x\n---\n");
    return root;
  }

  it("exposes each skill under .claude/skills and .agents/skills, idempotently", () => {
    const root = fakeRepo();
    const first = linkSkills(root);
    expect(first).toHaveLength(TARGET_DIRS.length);
    for (const dir of TARGET_DIRS) {
      expect(existsSync(join(root, dir, "demo", "SKILL.md"))).toBe(true);
    }
    const second = linkSkills(root);
    expect(second.map((entry) => entry.mode)).toEqual(first.map((entry) => entry.mode));
    for (const dir of TARGET_DIRS) {
      expect(existsSync(join(root, dir, "demo", "SKILL.md"))).toBe(true);
    }
  });

  it("never touches folders it does not manage", () => {
    const root = fakeRepo();
    const mine = join(root, ".claude", "skills", "demo");
    mkdirSync(mine, { recursive: true });
    writeFileSync(join(mine, "mine.txt"), "keep");
    const entries = linkSkills(root);
    expect(entries.find((entry) => entry.target === ".claude/skills/demo")?.mode).toBe("skipped");
    expect(readFileSync(join(mine, "mine.txt"), "utf8")).toBe("keep");
  });
});

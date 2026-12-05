// Makes every skills/<name>/ available to Claude Code (.claude/skills) and to Codex and other
// agents (.agents/skills). skills/ is the single source; the generated folders are gitignored.
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export type LinkMode = "linked" | "copied" | "skipped";

export type LinkEntry = {
  skill: string;
  target: string;
  mode: LinkMode;
  note?: string;
};

export const TARGET_DIRS = [".claude/skills", ".agents/skills"];
export const MARKER = ".sonar-managed";

function listSkills(root: string): string[] {
  const dir = join(root, "skills");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, "SKILL.md")))
    .map((entry) => entry.name)
    .sort();
}

function lstatOrNull(path: string): ReturnType<typeof lstatSync> | null {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

// Returns true when the path is free (or was a stale link/copy we manage and have now removed).
function clearManaged(path: string): boolean {
  const stat = lstatOrNull(path);
  if (!stat) return true;
  if (stat.isSymbolicLink()) {
    rmSync(path, { force: true });
    return true;
  }
  if (stat.isDirectory() && existsSync(join(path, MARKER))) {
    rmSync(path, { recursive: true, force: true });
    return true;
  }
  return false;
}

export function linkSkills(root: string): LinkEntry[] {
  const entries: LinkEntry[] = [];
  const skills = listSkills(root);
  for (const targetDir of TARGET_DIRS) {
    const base = join(root, targetDir);
    mkdirSync(base, { recursive: true });
    for (const skill of skills) {
      const source = join(root, "skills", skill);
      const path = join(base, skill);
      const target = `${targetDir}/${skill}`;
      if (!clearManaged(path)) {
        entries.push({
          skill,
          target,
          mode: "skipped",
          note: "a folder you created already exists there; left untouched",
        });
        continue;
      }
      try {
        symlinkSync(source, path, process.platform === "win32" ? "junction" : "dir");
        entries.push({ skill, target, mode: "linked" });
      } catch {
        rmSync(path, { recursive: true, force: true });
        cpSync(source, path, { recursive: true });
        writeFileSync(join(path, MARKER), "managed by `npm run sonar -- link-skills`\n");
        entries.push({ skill, target, mode: "copied" });
      }
    }
  }
  return entries;
}

export function runLinkSkills(root: string): number {
  const entries = linkSkills(root);
  if (entries.length === 0) {
    console.log("No skills found in skills/ (each skill needs skills/<name>/SKILL.md).");
    return 1;
  }
  for (const entry of entries) {
    const note = entry.note ? ` (${entry.note})` : "";
    console.log(`${entry.mode.padEnd(7)} ${entry.target}${note}`);
  }
  const count = (mode: LinkMode) => entries.filter((entry) => entry.mode === mode).length;
  console.log(
    `\n${count("linked")} linked, ${count("copied")} copied, ${count("skipped")} skipped.`,
  );
  if (count("copied") > 0) {
    console.log("Symlinks were not available, so skills were copied. Re-run after editing them.");
  }
  return 0;
}

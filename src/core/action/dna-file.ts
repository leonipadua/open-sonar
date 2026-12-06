import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { workspaceRoot } from "../context/index.ts";

const MAX_DNA_BYTES = 200 * 1024;

function dnaPath(workspaceDir?: string): string {
  return join(workspaceRoot(workspaceDir), "company_dna.md");
}

/** Templates ship with the repo; the Next.js server runs with the repo as its working directory. */
function templatesDir(): string {
  return join(process.cwd(), "templates");
}

/** Contents of workspace/company_dna.md, or null when it does not exist yet. */
export function readDna(workspaceDir?: string): string | null {
  const path = dnaPath(workspaceDir);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

export function writeDna(markdown: string, workspaceDir?: string): void {
  if (Buffer.byteLength(markdown, "utf8") > MAX_DNA_BYTES) throw new Error("DNA too large.");
  mkdirSync(workspaceRoot(workspaceDir), { recursive: true });
  const text = markdown.endsWith("\n") ? markdown : `${markdown}\n`;
  writeFileSync(dnaPath(workspaceDir), text, "utf8");
}

export type DnaTemplate = { id: string; title: string };

/** Starter templates in templates/*.md (README excluded). */
export function listDnaTemplates(): DnaTemplate[] {
  const dir = templatesDir();
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".md") && file.toLowerCase() !== "readme.md")
    .sort()
    .map((file) => {
      const id = file.slice(0, -3);
      const heading = /^#[ \t]+(.+)$/m.exec(readFileSync(join(dir, file), "utf8"))?.[1];
      return { id, title: heading?.replace(/^Company DNA:\s*/i, "") ?? id };
    });
}

/** Copies a template to workspace/company_dna.md unless one already exists. */
export function applyDnaTemplate(id: string, workspaceDir?: string): void {
  if (!listDnaTemplates().some((template) => template.id === id)) {
    throw new Error("Unknown template.");
  }
  if (existsSync(dnaPath(workspaceDir))) throw new Error("company_dna.md already exists.");
  mkdirSync(workspaceRoot(workspaceDir), { recursive: true });
  copyFileSync(join(templatesDir(), `${id}.md`), dnaPath(workspaceDir));
}

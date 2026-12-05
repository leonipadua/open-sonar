import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// One-way dependency rule between the four core layers (see src/core/README.md).
const allowed: Record<string, string[]> = {
  ingestion: [],
  context: ["ingestion"],
  intelligence: ["context"],
  action: ["ingestion", "context", "intelligence"],
};

const coreDir = resolve(__dirname, "..", "src", "core");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });
}

function importedLayer(fromFile: string, specifier: string): string | null {
  let target: string | null = null;
  if (specifier.startsWith("@/core/")) target = join(coreDir, specifier.slice("@/core/".length));
  else if (specifier.startsWith(".")) target = resolve(fromFile, "..", specifier);
  if (!target) return null;
  const rel = relative(coreDir, target);
  if (rel.startsWith("..")) return null;
  const layer = rel.split(sep)[0];
  return layer in allowed ? layer : null;
}

describe("core layer boundaries", () => {
  for (const layer of Object.keys(allowed)) {
    it(`${layer} only imports ${allowed[layer].join(", ") || "nothing"}`, () => {
      const violations: string[] = [];
      for (const file of files(join(coreDir, layer))) {
        const source = readFileSync(file, "utf8");
        const specifiers = [...source.matchAll(/(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g)].map(
          (m) => m[1],
        );
        for (const spec of specifiers) {
          const target = importedLayer(file, spec);
          if (target && target !== layer && !allowed[layer].includes(target)) {
            violations.push(`${relative(coreDir, file)} -> ${spec}`);
          }
        }
      }
      expect(violations).toEqual([]);
    });
  }
});

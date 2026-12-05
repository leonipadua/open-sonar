import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkDna, DNA_SECTIONS } from "../src/core/context/index.ts";

const templatesDir = join(import.meta.dirname, "..", "templates");
const templates = ["agencia-marketing.md", "clinica-medica.md", "imobiliaria.md", "b2b-saas.md"];

describe("checkDna", () => {
  it.each(templates)("template %s has every required section", (file) => {
    const text = readFileSync(join(templatesDir, file), "utf8");
    expect(checkDna(text)).toEqual({ missing: [] });
  });

  it.each(templates)("template %s has the SPIN subsections", (file) => {
    const text = readFileSync(join(templatesDir, file), "utf8");
    for (const sub of ["Situation", "Problem", "Implication", "Need-payoff"]) {
      expect(text).toMatch(new RegExp(`^### ${sub}\s*$`, "m"));
    }
  });

  it("lists every template in templates/README.md", () => {
    const readme = readFileSync(join(templatesDir, "README.md"), "utf8");
    for (const file of readdirSync(templatesDir).filter((f) => f !== "README.md")) {
      expect(readme).toContain(file);
    }
  });

  it("reports missing headings for a partial document", () => {
    const partial = "# DNA\n\n## Company\nx\n\n## offer\ny\n\n### Do Not Say\nz\n";
    const { missing } = checkDna(partial);
    expect(missing).not.toContain("Company");
    expect(missing).not.toContain("Offer");
    expect(missing).toContain("Promise");
    expect(missing).toContain("Do Not Say");
    expect(missing).toHaveLength(DNA_SECTIONS.length - 2);
  });

  it("reports everything missing for an empty document", () => {
    expect(checkDna("").missing).toEqual(DNA_SECTIONS.map((s) => s.heading));
  });
});

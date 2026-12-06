import { describe, expect, it } from "vitest";

// West of UTC, where a bare date parsed as UTC midnight falls on the previous day.
process.env.TZ = "America/Sao_Paulo";
const { formatDate } = await import("../src/app/_lib/format.ts");

describe("formatDate", () => {
  it("shows a bare YYYY-MM-DD as that same day", () => {
    expect(formatDate("2026-12-05")).toMatch(/^05 de dez/);
  });

  it("leaves unparseable input as is", () => {
    expect(formatDate("soon")).toBe("soon");
  });
});

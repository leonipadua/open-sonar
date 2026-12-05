import { describe, expect, it, vi } from "vitest";
import { help, main } from "../scripts/sonar";

describe("sonar CLI", () => {
  it("lists commands in help", () => {
    expect(help()).toContain("Usage: npm run sonar -- <command>");
    expect(help()).toContain("version");
  });

  it("returns 1 for an unknown command", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await main(["nope"])).toBe(1);
    err.mockRestore();
  });

  it("prints the version", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect(await main(["--version"])).toBe(0);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\d+\.\d+\.\d+$/));
    log.mockRestore();
  });
});

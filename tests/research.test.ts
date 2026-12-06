import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendEvent, readConfig, readHistory } from "../src/core/context/index.ts";
import { recordFinding, searchBudget, tavilySearch } from "../src/core/intelligence/index.ts";

let ws: string;
beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "sonar-"));
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

const finding = {
  url: "https://example.com/news?utm_source=x",
  title: "Clinic opens new unit",
  summary: "The clinic opened a second unit in town.",
  relevance: 0.8,
};

describe("readConfig", () => {
  it("returns defaults when there is no file", () => {
    expect(readConfig(ws).research).toEqual({
      maxSearchesPerLead: 3,
      provider: "native",
      minRelevance: 0.6,
    });
  });

  it("applies overrides and keeps unknown keys", () => {
    writeFileSync(
      join(ws, "config.json"),
      JSON.stringify({ research: { provider: "tavily", maxSearchesPerLead: 5 }, other: 1 }),
    );
    const config = readConfig(ws);
    expect(config.research.provider).toBe("tavily");
    expect(config.research.maxSearchesPerLead).toBe(5);
    expect(config.research.minRelevance).toBe(0.6);
    expect((config as Record<string, unknown>).other).toBe(1);
  });
});

describe("recordFinding", () => {
  it("records, then flags a duplicate, then flags already-sent", () => {
    expect(recordFinding("ana", finding, ws).status).toBe("recorded");
    const again = { ...finding, url: "https://example.com/news" };
    expect(recordFinding("ana", again, ws).status).toBe("duplicate");
    expect(readHistory("ana", ws)).toHaveLength(1);

    appendEvent(
      "ana",
      {
        type: "sent",
        at: "2026-01-10T12:00:00.000Z",
        channel: "whatsapp-web",
        message: "hi",
        source_url: "https://other.com/a",
      },
      ws,
    );
    const sentFinding = { ...finding, url: "https://other.com/a", summary: "Something else." };
    expect(recordFinding("ana", sentFinding, ws).status).toBe("already-sent");
    expect(readHistory("ana", ws)).toHaveLength(2);
  });
});

describe("searchBudget", () => {
  it("counts researched events dated today", () => {
    const now = new Date("2026-03-05T15:00:00.000Z");
    const researched = (at: string, n: string) => ({
      type: "researched",
      at,
      url: `https://a.com/${n}`,
      title: "t",
      summary: "s",
      relevance: 0.7,
      content_hash: n,
    });
    appendEvent("ana", researched("2026-03-05T09:00:00.000Z", "1"), ws);
    appendEvent("ana", researched("2026-03-04T09:00:00.000Z", "2"), ws);
    expect(searchBudget("ana", readConfig(ws), now, ws)).toEqual({ used: 1, max: 3, remaining: 2 });
  });
});

describe("tavilySearch", () => {
  it("sends the expected request and maps results", async () => {
    let captured: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      captured = { url, init };
      return new Response(
        JSON.stringify({
          results: [
            { url: "https://a.com", title: "A", content: "text", published_date: "2026-01-01" },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const results = await tavilySearch("q", { maxResults: 2, apiKey: "k", fetchImpl });
    expect(captured?.url).toBe("https://api.tavily.com/search");
    expect(captured?.init.method).toBe("POST");
    expect((captured?.init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(JSON.parse(String(captured?.init.body))).toEqual({
      query: "q",
      max_results: 2,
      search_depth: "basic",
      include_raw_content: false,
    });
    expect(results).toEqual([
      { url: "https://a.com", title: "A", content: "text", published_date: "2026-01-01" },
    ]);
  });

  it("throws on a 401", async () => {
    const deny = async () => new Response("bad key", { status: 401 });
    const fetchImpl = deny as unknown as typeof fetch;
    await expect(tavilySearch("q", { apiKey: "k", fetchImpl })).rejects.toThrow(/401/);
  });
});

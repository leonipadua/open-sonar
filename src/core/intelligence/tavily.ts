export type TavilyResult = {
  url: string;
  title: string;
  content: string;
  published_date?: string;
};

export type TavilyOptions = {
  maxResults?: number;
  apiKey: string;
  /** Injectable for tests; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
};

const ENDPOINT = "https://api.tavily.com/search";

export async function tavilySearch(query: string, options: TavilyOptions): Promise<TavilyResult[]> {
  const doFetch = options.fetchImpl ?? fetch;
  const response = await doFetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      query,
      max_results: options.maxResults ?? 5,
      search_depth: "basic",
      include_raw_content: false,
    }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(`Tavily search failed (HTTP ${response.status})${detail ? `: ${detail}` : ""}`);
  }
  const data = (await response.json()) as { results?: Array<Record<string, unknown>> };
  return (data.results ?? []).map((item) => {
    const result: TavilyResult = {
      url: String(item.url ?? ""),
      title: String(item.title ?? ""),
      content: String(item.content ?? ""),
    };
    if (typeof item.published_date === "string") result.published_date = item.published_date;
    return result;
  });
}

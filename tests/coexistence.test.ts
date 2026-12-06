import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendEvent,
  readConfig,
  readHistory,
  writeConfig,
  writeLead,
} from "../src/core/context/index.ts";
import {
  CloudApiSender,
  OutsideWindowError,
  lastInboundAt,
  planFor,
  runSend,
  sendQueue,
  windowState,
} from "../src/core/action/send/index.ts";
import type { CoexistenceConfig } from "../src/core/action/send/index.ts";

const NOW = new Date("2026-03-10T15:00:00.000Z");
const at = NOW.toISOString();
const HOURS = 60 * 60 * 1000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOURS).toISOString();

const ENV = { WHATSAPP_TOKEN: "tok-123", WHATSAPP_PHONE_NUMBER_ID: "555" };
const CONFIG: CoexistenceConfig = {
  apiVersion: "v23.0",
  templateName: "reengage",
  templateLanguage: "pt_BR",
};

type Call = { url: string; init: RequestInit };

function fakeFetch(response: { status?: number; body?: unknown } = {}) {
  const calls: Call[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(response.body ?? { messages: [{ id: "wamid" }] }), {
      status: response.status ?? 200,
    });
  }) as typeof fetch;
  return { calls, impl };
}

function sender(config: Partial<CoexistenceConfig>, fetchImpl: typeof fetch) {
  return new CloudApiSender({
    coexistence: { ...CONFIG, ...config },
    env: ENV,
    fetchImpl,
    now: () => NOW,
  });
}

const bodyOf = (call: Call | undefined) => JSON.parse(String(call?.init.body));

describe("CloudApiSender", () => {
  it("sends free text inside the 24h window with the bearer token", async () => {
    const { calls, impl } = fakeFetch();
    const s = sender({}, impl);
    await s.open();
    await s.send("+55 82 99999-0000", "Olá Ana", { lastInboundAt: ago(23), name: "Ana Souza" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://graph.facebook.com/v23.0/555/messages");
    expect(calls[0]?.init.method).toBe("POST");
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok-123");
    expect(bodyOf(calls[0])).toEqual({
      messaging_product: "whatsapp",
      to: "5582999990000",
      type: "text",
      text: { body: "Olá Ana", preview_url: true },
    });
  });

  it("sends only the template with the first name outside the window", async () => {
    const { calls, impl } = fakeFetch();
    const s = sender({}, impl);
    await s.open();
    await s.send("+55 82 99999-0000", "Olá Ana", { lastInboundAt: ago(25), name: "Ana Souza" });
    expect(bodyOf(calls[0])).toEqual({
      messaging_product: "whatsapp",
      to: "5582999990000",
      type: "template",
      template: {
        name: "reengage",
        language: { code: "pt_BR" },
        components: [{ type: "body", parameters: [{ type: "text", text: "Ana" }] }],
      },
    });
    expect(JSON.stringify(bodyOf(calls[0]))).not.toContain("Olá Ana");
  });

  it("treats a lead that never replied as outside the window", async () => {
    const { calls, impl } = fakeFetch();
    const s = sender({}, impl);
    await s.open();
    await s.send("+5582999990000", "Olá", { name: "Bia" });
    expect(bodyOf(calls[0]).type).toBe("template");
  });

  it("throws OutsideWindowError without a template and calls nothing", async () => {
    const { calls, impl } = fakeFetch();
    const s = sender({ templateName: null }, impl);
    await s.open();
    const result = s.send("+5582999990000", "Olá", { name: "Bia" });
    await expect(result).rejects.toBeInstanceOf(OutsideWindowError);
    expect(calls).toHaveLength(0);
  });

  it("propagates Meta's error message on a non-2xx response", async () => {
    const { impl } = fakeFetch({ status: 400, body: { error: { message: "Invalid parameter" } } });
    const s = sender({}, impl);
    await s.open();
    const result = s.send("+5582999990000", "Olá", { lastInboundAt: ago(1) });
    await expect(result).rejects.toThrow("Invalid parameter");
  });

  it("falls back to the HTTP status when the error body is not JSON", async () => {
    const impl = (async () => new Response("bad gateway", { status: 502 })) as typeof fetch;
    const s = sender({}, impl);
    await s.open();
    const result = s.send("+5582999990000", "Olá", { lastInboundAt: ago(1) });
    await expect(result).rejects.toThrow("HTTP 502");
  });

  it("open() fails with a clear error when the env vars are missing", async () => {
    const s = new CloudApiSender({ coexistence: CONFIG, env: { WHATSAPP_TOKEN: "x" } });
    await expect(s.open()).rejects.toThrow("WHATSAPP_PHONE_NUMBER_ID");
    const none = new CloudApiSender({ coexistence: CONFIG, env: {} });
    await expect(none.open()).rejects.toThrow("WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID");
  });
});

describe("window helpers", () => {
  it("uses the latest replied event and the 24h boundary", () => {
    expect(lastInboundAt([])).toBeUndefined();
    const events = [
      { type: "replied" as const, at: ago(30), summary: "a" },
      { type: "replied" as const, at: ago(2), summary: "b" },
    ];
    expect(lastInboundAt(events)).toBe(ago(2));
    expect(windowState(ago(23.9), NOW)).toBe("open");
    expect(windowState(ago(24), NOW)).toBe("closed");
    expect(windowState(undefined, NOW)).toBe("closed");
    expect(planFor("open", null)).toBe("text");
    expect(planFor("closed", "t")).toBe("template");
    expect(planFor("closed", null)).toBe("blocked");
  });
});

describe("runSend with the Cloud API", () => {
  let ws: string;
  beforeEach(() => {
    ws = mkdtempSync(join(tmpdir(), "sonar-coex-"));
  });
  afterEach(() => rmSync(ws, { recursive: true, force: true }));

  function lead(slug: string): void {
    writeLead({ slug, name: `${slug} Lead`, phone: "+55 82 99999-0000", created_at: at }, ws);
    appendEvent(slug, { type: "approved", at, batch: "b1", message: `Hello ${slug}` }, ws);
  }

  const base = {
    now: () => NOW,
    sleep: () => Promise.resolve(),
    confirm: () => Promise.resolve(true),
  };

  it("sends text to a lead who replied and records channel coexistence", async () => {
    lead("ana");
    appendEvent("ana", { type: "replied", at: ago(3), summary: "ok" }, ws);
    const { calls, impl } = fakeFetch();
    const summary = await runSend({ ...base, workspaceDir: ws, sender: sender({}, impl) });
    expect(summary.sent).toEqual(["ana"]);
    expect(bodyOf(calls[0]).type).toBe("text");
    const sent = readHistory("ana", ws).find((event) => event.type === "sent");
    expect(sent).toMatchObject({ channel: "coexistence", message: "Hello ana" });
  });

  it("records send_failed and stops outside the window without a template", async () => {
    lead("ana");
    lead("bia");
    const { calls, impl } = fakeFetch();
    const summary = await runSend({
      ...base,
      workspaceDir: ws,
      sender: sender({ templateName: null }, impl),
    });
    expect(summary.sent).toEqual([]);
    expect(summary.failed?.slug).toBe("ana");
    expect(calls).toHaveLength(0);
    const failed = readHistory("ana", ws).find((event) => event.type === "send_failed");
    expect(failed).toMatchObject({ channel: "coexistence" });
    expect(readHistory("bia", ws).some((event) => event.type === "send_failed")).toBe(false);
  });

  it("sends the template once and keeps the approved draft queued until a reply", async () => {
    lead("ana");
    const { calls, impl } = fakeFetch();
    const run = () => runSend({ ...base, workspaceDir: ws, sender: sender({}, impl) });

    await run();
    expect(bodyOf(calls[0]).type).toBe("template");
    const first = readHistory("ana", ws).filter((event) => event.type === "sent");
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ message: "[template: reengage]" });
    expect(first[0]).not.toHaveProperty("source_url");
    expect(sendQueue(ws).map((item) => item.slug)).toEqual(["ana"]);

    const second = await run();
    expect(calls).toHaveLength(1);
    expect(second.sent).toEqual([]);
    expect(second.failed).toBeUndefined();

    appendEvent("ana", { type: "replied", at: ago(1), summary: "oi" }, ws);
    await run();
    expect(calls).toHaveLength(2);
    expect(bodyOf(calls[1])).toMatchObject({ type: "text", text: { body: "Hello ana" } });
    expect(sendQueue(ws)).toEqual([]);
  });
});

describe("coexistence config", () => {
  let ws: string;
  beforeEach(() => {
    ws = mkdtempSync(join(tmpdir(), "sonar-coex-cfg-"));
  });
  afterEach(() => rmSync(ws, { recursive: true, force: true }));

  it("has defaults and keeps the other blocks", () => {
    const config = readConfig(ws);
    expect(config.coexistence).toEqual({
      apiVersion: "v23.0",
      templateName: null,
      templateLanguage: "pt_BR",
    });
    expect(config.sending.dailyLimit).toBe(30);
  });

  it("merges a template name without losing the defaults", () => {
    const config = writeConfig({ coexistence: { templateName: "reengage" } }, ws);
    expect(config.coexistence.templateName).toBe("reengage");
    expect(config.coexistence.apiVersion).toBe("v23.0");
  });
});

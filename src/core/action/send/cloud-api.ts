import { readConfig } from "../../context/index.ts";
import { AwaitingReplyError, planFor, templateMarker, windowState } from "./window.ts";
import type { Config } from "../../context/index.ts";
import type { SendContext, SendResult, Sender } from "./whatsapp-web.ts";

export type CoexistenceConfig = Config["coexistence"];

/** The lead is outside the 24h window and no re-engagement template is configured. */
export class OutsideWindowError extends Error {
  constructor(phone: string) {
    super(
      `${phone} has not written in the last 24 hours, so free text is not allowed by WhatsApp. ` +
        "Set coexistence.templateName to an approved template, or wait for the lead to reply.",
    );
    this.name = "OutsideWindowError";
  }
}

export type CloudApiOptions = {
  coexistence: CoexistenceConfig;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
};

function firstName(name: string | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? "";
}

async function metaError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const error = (body as { error?: { message?: unknown } } | null)?.error;
    if (typeof error?.message === "string") return error.message;
  } catch {
    // Not JSON: fall through to the status line.
  }
  return `HTTP ${response.status}`;
}

/**
 * Sends through the WhatsApp Cloud API (Coexistence). Free text only goes out inside the 24h
 * window after the lead's last reply. Outside it, only the approved re-engagement template is
 * sent, once per approval: the approved draft is NOT delivered then and stays queued until the
 * lead answers and the window opens. Without a template, it throws.
 */
export class CloudApiSender implements Sender {
  readonly channel = "coexistence";
  private readonly coexistence: CoexistenceConfig;
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;
  private token = "";
  private phoneNumberId = "";

  constructor(options: CloudApiOptions) {
    this.coexistence = options.coexistence;
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
  }

  /** Reads the coexistence block from workspace/config.json. */
  static fromWorkspace(workspaceDir?: string): CloudApiSender {
    return new CloudApiSender({ coexistence: readCoexistenceConfig(workspaceDir) });
  }

  async open(): Promise<void> {
    const token = this.env.WHATSAPP_TOKEN?.trim();
    const phoneNumberId = this.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const missing = [
      token ? "" : "WHATSAPP_TOKEN",
      phoneNumberId ? "" : "WHATSAPP_PHONE_NUMBER_ID",
    ].filter(Boolean);
    if (!token || !phoneNumberId) {
      throw new Error(`Missing ${missing.join(" and ")} in .env (see docs/coexistence.md).`);
    }
    this.token = token;
    this.phoneNumberId = phoneNumberId;
  }

  async send(
    phone: string,
    message: string,
    context: SendContext = {},
  ): Promise<SendResult | void> {
    const state = windowState(context.lastInboundAt, this.now());
    const { templateName, templateLanguage } = this.coexistence;
    const plan = planFor(state, templateName);
    const to = phone.replace(/\D/g, "");
    if (plan === "blocked") throw new OutsideWindowError(phone);
    if (plan === "template" && context.templateSentAfterApproval) {
      throw new AwaitingReplyError(phone);
    }
    const payload =
      plan === "text"
        ? {
            messaging_product: "whatsapp",
            to,
            type: "text",
            text: { body: message, preview_url: true },
          }
        : {
            messaging_product: "whatsapp",
            to,
            type: "template",
            template: {
              name: templateName,
              language: { code: templateLanguage },
              components: [
                { type: "body", parameters: [{ type: "text", text: firstName(context.name) }] },
              ],
            },
          };
    const url = `https://graph.facebook.com/${this.coexistence.apiVersion}/${this.phoneNumberId}/messages`;
    const response = await this.fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`WhatsApp Cloud API: ${await metaError(response)}`);
    if (plan === "template" && templateName) return { delivered: templateMarker(templateName) };
  }

  async close(): Promise<void> {
    // Nothing to release: every message is one HTTPS request.
  }
}

export function readCoexistenceConfig(workspaceDir?: string): CoexistenceConfig {
  return readConfig(workspaceDir).coexistence;
}

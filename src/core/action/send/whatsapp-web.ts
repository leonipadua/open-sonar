import { join } from "node:path";
import { workspaceRoot } from "../../context/index.ts";
import type { BrowserContext, Page } from "playwright";

/** Extra facts about the lead that some senders need (the Cloud API 24h window and template). */
export type SendContext = {
  /** ISO time of the lead's latest `replied` event, if any. */
  lastInboundAt?: string;
  name?: string;
  /** A re-engagement template already went out after the current approval. */
  templateSentAfterApproval?: boolean;
};

/** What actually reached the lead, when it is not the approved message itself. */
export type SendResult = { delivered: string };

export interface Sender {
  /** Recorded on `sent` and `send_failed` events. Defaults to `whatsapp-web`. */
  readonly channel?: "whatsapp-web" | "coexistence";
  open(): Promise<void>;
  send(phone: string, message: string, context?: SendContext): Promise<SendResult | void>;
  close(): Promise<void>;
}

/** The number is not on WhatsApp (or is malformed). Not a transient error. */
export class InvalidPhoneError extends Error {
  constructor(phone: string) {
    super(`WhatsApp reports that ${phone} is not a valid WhatsApp number`);
    this.name = "InvalidPhoneError";
  }
}

// WhatsApp Web changes its markup often. Every selector lives here so a break is a one-line fix.
// Prefer roles/aria attributes over generated class names. Unverified against the live site.
export const SELECTORS = {
  compose: 'footer [contenteditable="true"]',
  dialog: '[role="dialog"]',
  chatList: "#pane-side",
  outgoing: ".message-out",
} as const;

const INVALID_PHONE_TEXT = /invalid|inválid|not on whatsapp|não está no whatsapp/i;

const COMPOSE_TIMEOUT_MS = 90_000;
const CONFIRM_TIMEOUT_MS = 20_000;
const LOGIN_TIMEOUT_MS = 5 * 60_000;

export function sendUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://web.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(message)}`;
}

export function profileDir(workspaceDir?: string): string {
  return join(workspaceRoot(workspaceDir), ".whatsapp-profile");
}

export class PlaywrightSender implements Sender {
  private context: BrowserContext | undefined;
  private page: Page | undefined;
  private readonly workspaceDir: string | undefined;

  constructor(workspaceDir?: string) {
    this.workspaceDir = workspaceDir;
  }

  async open(): Promise<void> {
    const { chromium } = await import("playwright");
    const dir = profileDir(this.workspaceDir);
    try {
      // The installed Google Chrome is preferred; the bundled Chromium is the fallback.
      this.context = await chromium.launchPersistentContext(dir, {
        headless: false,
        channel: "chrome",
      });
    } catch {
      try {
        this.context = await chromium.launchPersistentContext(dir, { headless: false });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Could not start a browser. Install Google Chrome or run: npx playwright install chromium (${reason})`,
          { cause: error },
        );
      }
    }
    this.page = this.context.pages()[0] ?? (await this.context.newPage());
  }

  private requirePage(): Page {
    if (!this.page || this.page.isClosed()) throw new Error("The browser window is not open");
    return this.page;
  }

  /** For `send login`: wait for the chat list (QR scanned). False if the window was closed. */
  async waitUntilLoggedIn(): Promise<boolean> {
    const page = this.requirePage();
    await page.goto("https://web.whatsapp.com/", { waitUntil: "domcontentloaded" });
    const closed = new Promise<boolean>((resolve) => page.once("close", () => resolve(false)));
    const ready = page.waitForSelector(SELECTORS.chatList, { timeout: LOGIN_TIMEOUT_MS });
    return Promise.race([
      closed,
      ready.then(
        () => true,
        () => false,
      ),
    ]);
  }

  async send(phone: string, message: string): Promise<void> {
    const page = this.requirePage();
    await page.goto(sendUrl(phone, message), { waitUntil: "domcontentloaded" });
    await this.waitForCompose(page, phone);
    const before = await page.locator(SELECTORS.outgoing).count();
    await page.locator(SELECTORS.compose).first().click();
    await page.keyboard.press("Enter");
    // Best effort: wait for a new outgoing bubble. A timeout is not treated as a failure,
    // since the message may still be on its way and a false failure would invite a resend.
    const arg = { selector: SELECTORS.outgoing, count: before };
    try {
      await page.waitForFunction(
        ({ selector, count }) => document.querySelectorAll(selector).length > count,
        arg,
        { timeout: CONFIRM_TIMEOUT_MS },
      );
    } catch {
      // Not confirmed in time; see above.
    }
  }

  private async waitForCompose(page: Page, phone: string): Promise<void> {
    const deadline = Date.now() + COMPOSE_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if ((await page.locator(SELECTORS.compose).count()) > 0) return;
      const dialog = page.locator(SELECTORS.dialog).first();
      if ((await dialog.count()) > 0) {
        const text = await dialog.innerText().catch(() => "");
        if (INVALID_PHONE_TEXT.test(text)) throw new InvalidPhoneError(phone);
      }
      await page.waitForTimeout(500);
    }
    throw new Error("Timed out waiting for the compose box. Is the session logged in?");
  }

  async close(): Promise<void> {
    await this.context?.close().catch(() => undefined);
    this.context = undefined;
    this.page = undefined;
  }
}

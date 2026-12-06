# Coexistence (WhatsApp Cloud API)

Open Sonar can send the messages you approved through Meta's official WhatsApp Cloud API. No browser, no QR code and no tokens spent per message. The price is a one-time Meta setup and one hard rule: the 24-hour window.

> Meta changes its consoles, prices and policies often. Anything marked "check Meta's current docs" may have moved.

## What Coexistence is

Coexistence lets one phone number work in two places at once: the **WhatsApp Business app** on your phone and the **WhatsApp Cloud API**. You keep chatting by hand, and software (Open Sonar) sends through the API from the same number. Messages sent by either side show up in both. Availability depends on country and account (check Meta's current docs).

## Prerequisites

- A Meta Business account (business.facebook.com), verified if Meta asks for it.
- A Meta app with the **WhatsApp** product added (developers.facebook.com).
- Your number onboarded for Coexistence through Embedded Signup. This usually goes through a Business Solution Provider, who gives you the onboarding link (check Meta's current docs).
- Node 24 or newer and the Open Sonar repository set up (see the README).

## 1. Get a permanent access token

Temporary tokens from the app dashboard expire in about a day. Create a permanent one:

1. In Meta Business Settings, go to **Users > System users** and add a system user (Admin role is simplest).
2. **Add assets**: give it your app and your WhatsApp account with full control.
3. **Generate token**, pick your app, choose the `whatsapp_business_messaging` and `whatsapp_business_management` permissions, and set no expiry.
4. Copy the token once. Treat it like a password.

## 2. Find the phone number id and the WABA id

In the Meta app dashboard, open **WhatsApp > API Setup**. You will see:

- **Phone number ID**: the id of the number you send from (not the phone number itself).
- **WhatsApp Business Account ID** (WABA ID).

## 3. Fill in `.env`

Copy `.env.example` to `.env` in the repository root and fill in:

```
WHATSAPP_TOKEN=your_permanent_token
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_WABA_ID=your_waba_id
```

`.env` is ignored by git. Never paste these values in a chat or an issue.

Then choose the mode (the `sonar-setup` skill does this for you):

```
npm run sonar -- config set sending.mode coexistence
```

## 4. The 24-hour customer service window

WhatsApp only lets a business send **free-form text** within 24 hours after the contact's last message to you. Open Sonar tracks this from the `replied` events in each lead's history:

| Lead state | What Open Sonar sends |
| --- | --- |
| Replied in the last 24 hours | Your approved message, as free text. |
| Never replied, or replied more than 24 hours ago, and a template is configured | **Only the template**, with the lead's first name. |
| Outside the window and no template | Nothing. The run records `send_failed` and stops. |

Follow-ups are usually sent to people who have not written recently, so in practice you need a template.

**Important:** when the template goes out, **your approved message text is not delivered**. The template re-opens the conversation. Once the lead answers, the window opens and the approved draft can be sent. Open Sonar records it as `sent` with the message `[template: <name>]`, keeps the approved draft in the queue, and does not send the template again for the same approval. When the lead replies (record it with a `replied` event), the next run sends the approved draft as free text.

Record replies so the window is known: `npm run sonar -- state append <slug> '{"type":"replied","at":"<ISO time>","summary":"<what they said>"}'`. Inspect what will happen for each approved lead with `npm run sonar -- send queue --json` (`window` is `open` or `closed`, `willSend` is `text`, `template` or `blocked`).

## 5. Create a re-engagement template

In WhatsApp Manager (business.facebook.com > WhatsApp Manager > Message templates) create a template:

- **Category**: Utility if it is about an existing relationship, Marketing otherwise. Meta decides the final category (check Meta's current docs).
- **Language**: for example Portuguese (Brazil), code `pt_BR`.
- **Body** with exactly one variable, the first name. Example:

  ```
  Oi {{1}}, tudo bem? Posso te mandar uma ideia rápida sobre o seu negócio?
  ```

- Provide a sample value for `{{1}}` (for example "Ana") and submit. Approval can take minutes to hours.

When approved, tell Open Sonar:

```
npm run sonar -- config set coexistence.templateName "your_template_name"
npm run sonar -- config set coexistence.templateLanguage pt_BR
```

The template must have a body with one variable and no header or buttons, because Open Sonar only fills the body.

Optional: `coexistence.apiVersion` (default `v23.0`) sets the Graph API version in the request URL. Check Meta's current docs for supported versions.

## Costs

Meta charges per delivered template conversation or message, depending on category and country. Free-form replies inside the window are generally free of per-message charges, but the rules and prices change (check Meta's current pricing page). Open Sonar does not track these costs.

## Limits

- The daily limit and random interval of `sending.*` still apply.
- New numbers start with a low messaging tier and Meta raises it as quality stays good (check Meta's current docs).
- Contacts who did not opt in, or report you, hurt your quality rating and can get the number restricted. Only message people with a real reason to expect it.
- Opt-outs are honored: a lead with `opted_out` never enters the queue.
- Open Sonar sends text and one template. It does not read incoming messages; you record replies as shown above.

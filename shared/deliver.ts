/**
 * Verification delivery for the deployed Worker.
 *
 * Email goes through the open-source Plunk platform (github.com/useplunk/plunk)
 * when its secret key is present, otherwise through Resend. SMS goes through
 * the free, open-source "SMS Gateway for Android" app (sends from your own
 * Android phone's SIM via its HTTP API) when its credentials are present,
 * otherwise through Twilio. The shape of each request is unit-tested in
 * scripts/verify-delivery.ts with a stubbed fetch, because this code cannot run
 * in local dev (no providers, no outbound mail).
 */

export interface DeliveryEnv {
  /** Plunk secret key (sk_...) from the dashboard; sending domain must be verified in Plunk. */
  PLUNK_API_KEY?: string;
  /** Optional Plunk send endpoint override (self-hosted Plunk). Defaults to the hosted API. */
  PLUNK_API_URL?: string;
  RESEND_API_KEY?: string;
  /** Verified sender, e.g. "FORM <hello@yourdomain.com>" (Plunk) or onboarding@resend.dev (Resend). */
  FORM_MAIL_FROM?: string;
  /** SMS Gateway for Android (github.com/capcom6/android-sms-gateway): Basic-auth username shown in the app. */
  SMS_GATEWAY_USERNAME?: string;
  /** SMS Gateway for Android: Basic-auth password shown in the app. */
  SMS_GATEWAY_PASSWORD?: string;
  /** Optional endpoint override (Local Server, e.g. http://192.168.1.5:8080/message). Defaults to the cloud server. */
  SMS_GATEWAY_URL?: string;
  /** Optional device id when the gateway account has more than one phone registered. */
  SMS_GATEWAY_DEVICE_ID?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  /** SMS sender: a Twilio phone number (+1...) or a Messaging Service SID (MG...). */
  TWILIO_FROM?: string;
  /** Optional Messaging Service SID; used instead of TWILIO_FROM when set. */
  TWILIO_MESSAGING_SERVICE_SID?: string;
}

export type Sender = (channel: "email" | "phone", target: string, code: string) => Promise<boolean>;

export type FetchLike = (input: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;

const trimmed = (value: string | undefined) => (typeof value === "string" ? value.trim() : "");

/** Free cloud relay of the SMS Gateway for Android app. */
export const SMS_GATEWAY_DEFAULT_URL = "https://api.sms-gate.app/3rdparty/v1/messages";

/** Hosted Plunk API. The old api.useplunk.com/v1/send now answers 410 Gone. */
export const PLUNK_DEFAULT_URL = "https://next-api.useplunk.com/v1/send";

/** Valid http(s) Plunk send endpoint: the hosted API unless PLUNK_API_URL points at a self-hosted Plunk. */
export function plunkUrl(env: DeliveryEnv): string | null {
  const raw = trimmed(env.PLUNK_API_URL) || PLUNK_DEFAULT_URL;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Plunk only accepts secret keys (sk_...); a public pk_ key is rejected by its API. */
function plunkReady(env: DeliveryEnv): boolean {
  return Boolean(/^sk_/.test(trimmed(env.PLUNK_API_KEY)) && mailAddress(env.FORM_MAIL_FROM) && plunkUrl(env));
}

function resendReady(env: DeliveryEnv): boolean {
  return Boolean(trimmed(env.RESEND_API_KEY) && mailAddress(env.FORM_MAIL_FROM));
}

/** Valid http(s) message endpoint: the cloud server unless SMS_GATEWAY_URL points at a Local Server. */
export function gatewayUrl(env: DeliveryEnv): string | null {
  const raw = trimmed(env.SMS_GATEWAY_URL) || SMS_GATEWAY_DEFAULT_URL;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function gatewayReady(env: DeliveryEnv): boolean {
  return Boolean(trimmed(env.SMS_GATEWAY_USERNAME) && trimmed(env.SMS_GATEWAY_PASSWORD) && gatewayUrl(env));
}

function twilioReady(env: DeliveryEnv): boolean {
  return Boolean(
    trimmed(env.TWILIO_ACCOUNT_SID) &&
      trimmed(env.TWILIO_AUTH_TOKEN) &&
      (trimmed(env.TWILIO_MESSAGING_SERVICE_SID) || trimmed(env.TWILIO_FROM)),
  );
}

export function deliveryConfigured(env: DeliveryEnv): { email: boolean; phone: boolean } {
  const email = plunkReady(env) || resendReady(env);
  const phone = gatewayReady(env) || twilioReady(env);
  return { email, phone };
}

/** Trim and strip a display name like "FORM <hi@x.com>" down to the address Resend needs. */
export function mailAddress(from: string | undefined): string | null {
  if (!from) return null;
  const angled = /<([^>]+)>/.exec(from);
  const address = (angled ? angled[1] : from).trim();
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(address) ? address : null;
}

/** Split "FORM <hi@x.com>" into display name + address; a bare address has no name. */
export function mailFrom(from: string | undefined): { name?: string; email: string } | null {
  const email = mailAddress(from);
  if (!email) return null;
  const angled = /<([^>]+)>/.exec(from ?? "");
  const name = angled ? (from ?? "").replace(angled[0], "").trim() : "";
  return name ? { name, email } : { email };
}

export function codeMessage(code: string): { subject: string; text: string; html: string } {
  return {
    subject: `${code} is your FORM code`,
    text: `Your FORM verification code is ${code}. It expires in 10 minutes. If you did not sign up, ignore this message.`,
    html:
      `<div style="font-family:system-ui,-apple-system,sans-serif;color:#10231a;line-height:1.5">` +
      `<h2 style="margin:0 0 4px;font-size:18px">Your FORM code</h2>` +
      `<p style="font-size:30px;letter-spacing:6px;font-weight:700;margin:14px 0">${code}</p>` +
      `<p style="color:#40544a;margin:0">It expires in 10 minutes. If you did not sign up, ignore this email.</p>` +
      `</div>`,
  };
}

export function smsBody(code: string): string {
  return `FORM: your verification code is ${code}. It expires in 10 minutes.`;
}

/**
 * Plunk: POST JSON with a Bearer secret key. 200 means the email is queued.
 * Plunk builds the plain-text alternative from the HTML body itself.
 */
async function sendViaPlunk(env: DeliveryEnv, target: string, code: string, fetchImpl: FetchLike): Promise<boolean> {
  const url = plunkUrl(env);
  const key = trimmed(env.PLUNK_API_KEY);
  const from = mailFrom(env.FORM_MAIL_FROM);
  if (!url || !key || !from) return false;
  const message = codeMessage(code);
  const payload = {
    to: target,
    from: from.name ? { name: from.name, email: from.email } : from.email,
    subject: message.subject,
    body: message.html,
  };
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(15_000) : undefined;
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * SMS Gateway for Android: POST JSON to the phone's relay; 202 Accepted means
 * the message is queued to the device. Failures (401 bad credentials, 503
 * queue full or phone offline) and a silent phone (timeout) count as not sent.
 */
async function sendViaGateway(env: DeliveryEnv, target: string, code: string, fetchImpl: FetchLike): Promise<boolean> {
  const url = gatewayUrl(env);
  const user = trimmed(env.SMS_GATEWAY_USERNAME);
  const pass = trimmed(env.SMS_GATEWAY_PASSWORD);
  if (!url || !user || !pass) return false;
  const deviceId = trimmed(env.SMS_GATEWAY_DEVICE_ID);
  const payload: { textMessage: { text: string }; phoneNumbers: string[]; deviceId?: string } = {
    textMessage: { text: smsBody(code) },
    phoneNumbers: [target],
  };
  if (deviceId) payload.deviceId = deviceId;
  // The phone on the other end may be asleep; do not hold the sign-up request open forever.
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(15_000) : undefined;
  try {
    const auth = btoa(`${user}:${pass}`);
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Returns undefined when no provider is configured, so the router answers with a
 * clear "not configured" error instead of accepting unverified accounts.
 */
export function makeSender(env: DeliveryEnv, fetchImpl: FetchLike = fetch): Sender | undefined {
  const ready = deliveryConfigured(env);
  if (!ready.email && !ready.phone) return undefined;

  return async (channel, target, code) => {
    const resendKey = trimmed(env.RESEND_API_KEY);
    if (channel === "email") {
      // Prefer Plunk when it is set up; Resend stays as the alternative.
      if (plunkReady(env)) return sendViaPlunk(env, target, code, fetchImpl);
      if (!resendReady(env)) return false;
      const from = mailAddress(env.FORM_MAIL_FROM);
      if (!from) return false;
      // Keep the configured display name, but send from the bare address.
      const message = codeMessage(code);
      try {
        const res = await fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: trimmed(env.FORM_MAIL_FROM).includes("<") ? trimmed(env.FORM_MAIL_FROM) : from,
            to: target,
            subject: message.subject,
            text: message.text,
            html: message.html,
          }),
        });
        return res.ok;
      } catch {
        return false;
      }
    }

    if (!ready.phone) return false;
    // Prefer the phone gateway when it is set up; Twilio stays as the alternative.
    if (gatewayReady(env)) return sendViaGateway(env, target, code, fetchImpl);
    const body = new URLSearchParams({ To: target, Body: smsBody(code) });
    // A Messaging Service (or a sender that is itself a service SID) handles
    // number pools and local sender selection; otherwise send from the number.
    const serviceSid = trimmed(env.TWILIO_MESSAGING_SERVICE_SID) || (/^MG[0-9a-f]{32}$/i.test(trimmed(env.TWILIO_FROM)) ? trimmed(env.TWILIO_FROM) : "");
    if (serviceSid) body.set("MessagingServiceSid", serviceSid);
    else body.set("From", trimmed(env.TWILIO_FROM));
    const sid = trimmed(env.TWILIO_ACCOUNT_SID);
    const token = trimmed(env.TWILIO_AUTH_TOKEN);
    try {
      const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      });
      return res.ok;
    } catch {
      return false;
    }
  };
}

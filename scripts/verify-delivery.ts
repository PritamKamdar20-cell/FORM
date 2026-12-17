/**
 * Verification delivery checks: request shape for Plunk, Resend, SMS Gateway
 * for Android and Twilio, failure handling, and the missing-provider path.
 * fetch is stubbed, so no message is ever sent and no credential is needed.
 * Run with: bun scripts/verify-delivery.ts
 */
import {
  PLUNK_DEFAULT_URL,
  SMS_GATEWAY_DEFAULT_URL,
  codeMessage,
  deliveryConfigured,
  gatewayUrl,
  mailAddress,
  mailFrom,
  makeSender,
  plunkUrl,
  smsBody,
} from "../shared/deliver.ts";
import { routeAccount, type AccountStore, type AccountUser, type StoredCode } from "../shared/account.ts";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) pass += 1;
  else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

interface Captured {
  url: string;
  init: RequestInit;
}

function stub(status = 200) {
  const calls: Captured[] = [];
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status };
  };
  return { calls, fetchImpl };
}

console.log("Verification delivery checks");

// --- configuration and addressing
check("nothing configured gives no sender", makeSender({}) === undefined);
check(
  "email needs both key and sender",
  deliveryConfigured({ RESEND_API_KEY: "re_x" }).email === false &&
    deliveryConfigured({ RESEND_API_KEY: "re_x", FORM_MAIL_FROM: "hi@form.app" }).email === true,
);
check(
  "sms needs sid, token and from",
  deliveryConfigured({ TWILIO_ACCOUNT_SID: "AC1" }).phone === false &&
    deliveryConfigured({ TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_FROM: "+15550001" }).phone === true,
);
check(
  "sms works with a messaging service instead of a from number",
  deliveryConfigured({ TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_MESSAGING_SERVICE_SID: "MG" + "a".repeat(32) }).phone === true &&
    deliveryConfigured({ TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t" }).phone === false,
);
check(
  "unusable mail sender is not counted as email delivery",
  deliveryConfigured({ RESEND_API_KEY: "re_x", FORM_MAIL_FROM: "broken-sender" }).email === false,
);
check(
  "whitespace-only values are not counted as configured",
  deliveryConfigured({ RESEND_API_KEY: "   ", FORM_MAIL_FROM: "hi@form.app" }).email === false &&
    deliveryConfigured({ TWILIO_ACCOUNT_SID: " AC1 ", TWILIO_AUTH_TOKEN: " t ", TWILIO_FROM: "  " }).phone === false,
);
check(
  "sms gateway needs both username and password",
  deliveryConfigured({ SMS_GATEWAY_USERNAME: "gateway-user" }).phone === false &&
    deliveryConfigured({ SMS_GATEWAY_PASSWORD: "gateway-pass" }).phone === false &&
    deliveryConfigured({ SMS_GATEWAY_USERNAME: "gateway-user", SMS_GATEWAY_PASSWORD: "gateway-pass" }).phone === true,
);
check(
  "sms gateway credentials are trimmed and blank ones ignored",
  deliveryConfigured({ SMS_GATEWAY_USERNAME: "   ", SMS_GATEWAY_PASSWORD: "x" }).phone === false &&
    deliveryConfigured({ SMS_GATEWAY_USERNAME: " u ", SMS_GATEWAY_PASSWORD: " p " }).phone === true,
);
check(
  "sms gateway falls back to the free cloud relay",
  gatewayUrl({ SMS_GATEWAY_USERNAME: "u", SMS_GATEWAY_PASSWORD: "p" }) === SMS_GATEWAY_DEFAULT_URL &&
    gatewayUrl({}) === "https://api.sms-gate.app/3rdparty/v1/messages",
);
check(
  "sms gateway accepts a local server http url",
  gatewayUrl({ SMS_GATEWAY_URL: " http://192.168.1.5:8080/message " }) === "http://192.168.1.5:8080/message",
);
check(
  "sms gateway refuses a non-http or broken url",
  gatewayUrl({ SMS_GATEWAY_URL: "ftp://192.168.1.5/message" }) === null &&
    gatewayUrl({ SMS_GATEWAY_URL: "not a url" }) === null &&
    deliveryConfigured({ SMS_GATEWAY_USERNAME: "u", SMS_GATEWAY_PASSWORD: "p", SMS_GATEWAY_URL: "not a url" }).phone === false,
);
check(
  "plunk email needs a secret key (sk_) and a usable sender",
  deliveryConfigured({ PLUNK_API_KEY: "sk_test123" }).email === false &&
    deliveryConfigured({ PLUNK_API_KEY: "sk_test123", FORM_MAIL_FROM: "hi@form.app" }).email === true,
);
check(
  "plunk refuses a public key, a blank key and a broken sender",
  deliveryConfigured({ PLUNK_API_KEY: "pk_public123", FORM_MAIL_FROM: "hi@form.app" }).email === false &&
    deliveryConfigured({ PLUNK_API_KEY: "  sk_test123  ", FORM_MAIL_FROM: "broken-sender" }).email === false &&
    deliveryConfigured({ PLUNK_API_KEY: "   ", FORM_MAIL_FROM: "hi@form.app" }).email === false &&
    deliveryConfigured({ PLUNK_API_KEY: "sk_test123", FORM_MAIL_FROM: "hi@form.app" }).email === true,
);
check(
  "plunk falls back to the hosted api, not the retired v1 host",
  plunkUrl({ PLUNK_API_KEY: "sk_test123" }) === PLUNK_DEFAULT_URL &&
    plunkUrl({}) === "https://next-api.useplunk.com/v1/send" &&
    new URL(plunkUrl({})!).hostname === "next-api.useplunk.com",
);
check(
  "plunk accepts a self-hosted http(s) url and refuses a broken one",
  plunkUrl({ PLUNK_API_URL: " https://plunk.example.com/v1/send " }) === "https://plunk.example.com/v1/send" &&
    plunkUrl({ PLUNK_API_URL: "http://192.168.1.5:4000/v1/send" }) === "http://192.168.1.5:4000/v1/send" &&
    plunkUrl({ PLUNK_API_URL: "ftp://plunk.example.com/v1/send" }) === null &&
    plunkUrl({ PLUNK_API_URL: "not a url" }) === null &&
    deliveryConfigured({ PLUNK_API_KEY: "sk_test123", FORM_MAIL_FROM: "hi@form.app", PLUNK_API_URL: "not a url" }).email === false,
);
check(
  "sender display name is split from the address for plunk",
  mailFrom("FORM <hi@form.app>")?.name === "FORM" &&
    mailFrom("FORM <hi@form.app>")?.email === "hi@form.app" &&
    mailFrom("hi@form.app")?.name === undefined &&
    mailFrom("hi@form.app")?.email === "hi@form.app" &&
    mailFrom("broken") === null,
);
check("plain address is kept", mailAddress("hi@form.app") === "hi@form.app");
check("display name is stripped", mailAddress("FORM <hi@form.app>") === "hi@form.app");
check("invalid sender is refused", mailAddress("not-an-address") === null);
check("empty sender is refused", mailAddress(undefined) === null);

// --- message content
const mail = codeMessage("482913");
check("subject carries the code", mail.subject.includes("482913"));
check("text carries the code and expiry", mail.text.includes("482913") && mail.text.includes("10 minutes"));
check("html is self-contained and carries the code", mail.html.includes("482913") && !mail.html.includes("<script"));
check("sms body carries the code", smsBody("482913").includes("482913"));
check("code never appears in a URL-looking string", !/https?:\/\/.*482913/.test(mail.text + smsBody("482913")));

// --- Plunk request (open-source email platform)
{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "FORM <hi@form.app>" }, fetchImpl)!;
  const ok = await send("email", "runner@example.com", "111222");
  check("plunk send succeeds on 200", ok);
  check("plunk hits the current hosted send endpoint", calls[0]?.url === "https://next-api.useplunk.com/v1/send");
  check("plunk is a POST", calls[0]?.init.method === "POST");
  const headers = calls[0]?.init.headers as Record<string, string>;
  check("plunk uses the secret key as a bearer token", headers.Authorization === "Bearer sk_secretkey");
  check("plunk posts json", headers["Content-Type"] === "application/json");
  const body = JSON.parse(String(calls[0]?.init.body));
  const message = codeMessage("111222");
  check("plunk sends to the user", body.to === "runner@example.com");
  check("plunk sends the subject and html body with the code", body.subject === message.subject && body.body === message.html && body.body.includes("111222"));
  check("plunk gets the sender as name + address", body.from?.name === "FORM" && body.from?.email === "hi@form.app");
  check("plunk send has a timeout signal", calls[0]?.init.signal instanceof AbortSignal);
  check("plunk does not send a template id", !("template" in body));
}
{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender({ PLUNK_API_KEY: " sk_secretkey ", FORM_MAIL_FROM: " hi@form.app " }, fetchImpl)!;
  await send("email", "a@b.co", "123456");
  const headers = calls[0]?.init.headers as Record<string, string>;
  const body = JSON.parse(String(calls[0]?.init.body));
  check("plunk trims the key before use", headers.Authorization === "Bearer sk_secretkey");
  check("a bare plunk sender is sent as a plain address", body.from === "hi@form.app");
}
{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender(
    { PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "FORM <hi@form.app>", PLUNK_API_URL: " https://plunk.example.com/v1/send " },
    fetchImpl,
  )!;
  const ok = await send("email", "a@b.co", "123456");
  check("plunk can target a self-hosted instance", ok && calls[0]?.url === "https://plunk.example.com/v1/send");
}
{
  for (const status of [401, 403, 422, 500]) {
    const send = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "hi@form.app" }, stub(status).fetchImpl)!;
    check(`plunk treats ${status} as not sent`, (await send("email", "a@b.co", "123456")) === false);
  }
  const throwing = async () => {
    throw new Error("offline");
  };
  const offline = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "hi@form.app" }, throwing)!;
  check("plunk network throw returns false", (await offline("email", "a@b.co", "123456")) === false);
}
{
  const { calls, fetchImpl } = stub(200);
  const plunkOnly = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "hi@form.app" }, fetchImpl)!;
  check("phone send fails when only plunk is configured", (await plunkOnly("phone", "+91987", "123456")) === false);
  check("no request is made for phone without an sms provider", calls.length === 0);
  const publicKey = makeSender({ PLUNK_API_KEY: "pk_public", FORM_MAIL_FROM: "hi@form.app" }, fetchImpl);
  check("a plunk public key alone gives no sender", publicKey === undefined && calls.length === 0);
  const both = makeSender(
    { PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "hi@form.app", RESEND_API_KEY: "re_secret", SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" },
    fetchImpl,
  )!;
  const okMail = await both("email", "a@b.co", "123456");
  const okSms = await both("phone", "+91987", "123456");
  check(
    "plunk is preferred over resend and the phone gateway over twilio",
    okMail && okSms && calls.length === 2 && calls[0].url === PLUNK_DEFAULT_URL && calls[1].url === SMS_GATEWAY_DEFAULT_URL,
  );
}

// --- Resend request
{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender({ RESEND_API_KEY: "re_secret", FORM_MAIL_FROM: "FORM <hi@form.app>" }, fetchImpl)!;
  const ok = await send("email", "runner@example.com", "111222");
  check("resend send succeeds", ok);
  check("resend hits the emails endpoint", calls[0]?.url === "https://api.resend.com/emails");
  const body = JSON.parse(String(calls[0]?.init.body));
  check("resend uses a bearer token", String((calls[0]?.init.headers as Record<string, string>).Authorization) === "Bearer re_secret");
  check("resend sends to the user", body.to === "runner@example.com");
  check("resend keeps the display name in from", body.from === "FORM <hi@form.app>");
  check("resend body carries the code", body.text.includes("111222") && body.html.includes("111222"));
  check("resend is a POST", calls[0]?.init.method === "POST");
}

// --- Twilio request
{
  const { calls, fetchImpl } = stub(201);
  const send = makeSender(
    { TWILIO_ACCOUNT_SID: "AC123", TWILIO_AUTH_TOKEN: "tok456", TWILIO_FROM: "+15550001" },
    fetchImpl,
  )!;
  const ok = await send("phone", "+919876543210", "333444");
  check("twilio send succeeds", ok);
  check("twilio hits the account messages endpoint", calls[0]?.url === "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json");
  const form = new URLSearchParams(String(calls[0]?.init.body));
  check("twilio sends To, From and Body", form.get("To") === "+919876543210" && form.get("From") === "+15550001" && form.get("Body")?.includes("333444"));
  const auth = String((calls[0]?.init.headers as Record<string, string>).Authorization);
  check("twilio uses basic auth with sid and token", auth === `Basic ${btoa("AC123:tok456")}`);
  check("twilio posts a form body", String((calls[0]?.init.headers as Record<string, string>)["Content-Type"]).startsWith("application/x-www-form-urlencoded"));
}

// --- Twilio Messaging Service: a service SID is used instead of From
{
  const sid = "MG" + "0".repeat(32);
  const { calls, fetchImpl } = stub(201);
  const send = makeSender(
    { TWILIO_ACCOUNT_SID: "AC123", TWILIO_AUTH_TOKEN: "tok456", TWILIO_FROM: "+15550001", TWILIO_MESSAGING_SERVICE_SID: sid },
    fetchImpl,
  )!;
  await send("phone", "+919876543210", "777888");
  const form = new URLSearchParams(String(calls[0]?.init.body));
  check("messaging service sid is sent instead of from", form.get("MessagingServiceSid") === sid && form.get("From") === null);
}
{
  const sid = "MG" + "b".repeat(32);
  const { calls, fetchImpl } = stub(201);
  const send = makeSender({ TWILIO_ACCOUNT_SID: "AC123", TWILIO_AUTH_TOKEN: "tok456", TWILIO_FROM: sid }, fetchImpl)!;
  await send("phone", "+919876543210", "777888");
  const form = new URLSearchParams(String(calls[0]?.init.body));
  check("an MG sender in TWILIO_FROM is treated as a messaging service", form.get("MessagingServiceSid") === sid && form.get("From") === null);
}
{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender({ RESEND_API_KEY: " re_x ", FORM_MAIL_FROM: " hi@form.app " }, fetchImpl)!;
  await send("email", "a@b.co", "123456");
  const body = JSON.parse(String(calls[0]?.init.body));
  check("trimmed values are used for sending", String((calls[0]?.init.headers as Record<string, string>).Authorization) === "Bearer re_x" && body.from === "hi@form.app");
  const bare = stub(200);
  const bareSend = makeSender({ RESEND_API_KEY: "re_x", FORM_MAIL_FROM: "hi@form.app" }, bare.fetchImpl)!;
  await bareSend("email", "a@b.co", "123456");
  check("a bare sender address is sent as is", JSON.parse(String(bare.calls[0]?.init.body)).from === "hi@form.app");
}

// --- SMS Gateway for Android request (free, open-source phone gateway)
{
  const { calls, fetchImpl } = stub(202);
  const send = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, fetchImpl)!;
  const ok = await send("phone", "+919876543210", "555666");
  check("sms gateway send is accepted on 202", ok);
  check("sms gateway hits the cloud relay by default", calls[0]?.url === "https://api.sms-gate.app/3rdparty/v1/messages");
  check("sms gateway is a POST", calls[0]?.init.method === "POST");
  const headers = calls[0]?.init.headers as Record<string, string>;
  check("sms gateway uses basic auth with username and password", headers.Authorization === `Basic ${btoa("gwuser:gwpass")}`);
  check("sms gateway posts json", headers["Content-Type"] === "application/json");
  const body = JSON.parse(String(calls[0]?.init.body));
  check("sms gateway sends the code as a text message", body.textMessage?.text === smsBody("555666") && body.textMessage.text.includes("555666"));
  check("sms gateway sends to the user's number", Array.isArray(body.phoneNumbers) && body.phoneNumbers.length === 1 && body.phoneNumbers[0] === "+919876543210");
  check("sms gateway omits deviceId unless set", !("deviceId" in body));
  check("sms gateway send has a timeout signal", calls[0]?.init.signal instanceof AbortSignal);
}
{
  const { calls, fetchImpl } = stub(202);
  const send = makeSender(
    { SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass", SMS_GATEWAY_DEVICE_ID: " dev123 " },
    fetchImpl,
  )!;
  await send("phone", "+919876543210", "555666");
  check("sms gateway includes the chosen device id", JSON.parse(String(calls[0]?.init.body)).deviceId === "dev123");
}
{
  const { calls, fetchImpl } = stub(202);
  const send = makeSender(
    { SMS_GATEWAY_USERNAME: " gwuser ", SMS_GATEWAY_PASSWORD: " gwpass ", SMS_GATEWAY_URL: " http://192.168.1.5:8080/message " },
    fetchImpl,
  )!;
  const ok = await send("phone", "+919876543210", "555666");
  const headers = calls[0]?.init.headers as Record<string, string>;
  check("sms gateway can target a local server url", ok && calls[0]?.url === "http://192.168.1.5:8080/message");
  check("sms gateway trims credentials before basic auth", headers.Authorization === `Basic ${btoa("gwuser:gwpass")}`);
}
{
  const unauthorised = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, stub(401).fetchImpl)!;
  check("sms gateway treats unauthorised credentials as not sent", (await unauthorised("phone", "+91987", "123456")) === false);
  const busy = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, stub(503).fetchImpl)!;
  check("sms gateway treats a full queue or offline phone as not sent", (await busy("phone", "+91987", "123456")) === false);
  const bad = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, stub(400).fetchImpl)!;
  check("sms gateway treats a rejected request as not sent", (await bad("phone", "+91987", "123456")) === false);
  const throwing = async () => {
    throw new Error("offline");
  };
  const offline = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, throwing)!;
  check("sms gateway network throw returns false", (await offline("phone", "+91987", "123456")) === false);
}
{
  const { calls, fetchImpl } = stub(202);
  const gatewayOnly = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, fetchImpl)!;
  check("email send fails when only the sms gateway is configured", (await gatewayOnly("email", "a@b.co", "123456")) === false);
  check("no request is made for email without resend", calls.length === 0);
  check("the sms gateway still sends phone codes", await gatewayOnly("phone", "+91987", "123456"));
}
{
  const { calls, fetchImpl } = stub(202);
  const both = makeSender(
    {
      SMS_GATEWAY_USERNAME: "gwuser",
      SMS_GATEWAY_PASSWORD: "gwpass",
      TWILIO_ACCOUNT_SID: "AC123",
      TWILIO_AUTH_TOKEN: "tok456",
      TWILIO_FROM: "+15550001",
    },
    fetchImpl,
  )!;
  const ok = await both("phone", "+919876543210", "123456");
  check(
    "the sms gateway is preferred over twilio when both are configured",
    ok && calls.length === 1 && calls[0].url === SMS_GATEWAY_DEFAULT_URL,
  );
}

// --- failures are reported, never silent
{
  const { fetchImpl } = stub(500);
  const send = makeSender({ RESEND_API_KEY: "re", FORM_MAIL_FROM: "hi@form.app" }, fetchImpl)!;
  check("provider error returns false", (await send("email", "a@b.co", "999999")) === false);
}
{
  const throwing = async () => {
    throw new Error("offline");
  };
  const send = makeSender({ TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t", TWILIO_FROM: "+1" }, throwing)!;
  check("network throw returns false", (await send("phone", "+91987", "123456")) === false);
}
{
  const { calls, fetchImpl } = stub(200);
  const emailOnly = makeSender({ RESEND_API_KEY: "re", FORM_MAIL_FROM: "hi@form.app" }, fetchImpl)!;
  check("phone send fails when only email is configured", (await emailOnly("phone", "+91987", "123456")) === false);
  check("no request is made without a provider", calls.length === 0);
  const smsOnly = makeSender({ TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t", TWILIO_FROM: "+1" }, fetchImpl)!;
  check("email send fails when only sms is configured", (await smsOnly("email", "a@b.co", "123456")) === false);
}
{
  const { calls, fetchImpl } = stub(200);
  const brokenOnly = makeSender({ RESEND_API_KEY: "re", FORM_MAIL_FROM: "broken-sender" }, fetchImpl);
  check("an unusable mail sender alone gives no sender", brokenOnly === undefined && calls.length === 0);
  const brokenPlunk = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "broken-sender" }, fetchImpl);
  check("plunk with an unusable sender gives no sender", brokenPlunk === undefined && calls.length === 0);
  const fallback = stub(200);
  const resendWhenPlunkBroken = makeSender(
    { PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "hi@form.app", RESEND_API_KEY: "re_fallback", PLUNK_API_URL: "not a url" },
    fallback.fetchImpl,
  )!;
  check(
    "a broken plunk url falls back to resend instead of failing",
    (await resendWhenPlunkBroken("email", "a@b.co", "123456")) && fallback.calls[0]?.url === "https://api.resend.com/emails",
  );
  const withPhone = makeSender(
    { RESEND_API_KEY: "re", FORM_MAIL_FROM: "broken-sender", TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t", TWILIO_FROM: "+1" },
    fetchImpl,
  )!;
  check("unusable mail sender does not send but sms still can", (await withPhone("email", "a@b.co", "123456")) === false && calls.length === 0);
  check("the sms half still sends when mail is broken", await withPhone("phone", "+91987", "123456"));
}

// --- the router uses the sender: signup is only 201 once a message goes out
function memoryStore(): AccountStore {
  const users = new Map<string, { user: AccountUser; passwordHash: string }>();
  const codes = new Map<string, StoredCode>();
  const sessions = new Map<string, { userId: string; expiresAt: number }>();
  let n = 0;
  const key = (i: { email: string | null; phone: string | null }) => i.phone ?? i.email ?? "";
  return {
    async createUser(identity, passwordHash) {
      if (!key(identity) || users.has(key(identity))) return null;
      const user: AccountUser = { id: `u${++n}`, email: identity.email, phone: identity.phone, verified: false, createdAt: Date.now() };
      users.set(key(identity), { user, passwordHash });
      return user;
    },
    async userByIdentity(identity) {
      return users.get(key(identity)) ?? null;
    },
    async userById(id) {
      for (const r of users.values()) if (r.user.id === id) return r.user;
      return null;
    },
    async markVerified(id) {
      for (const r of users.values()) if (r.user.id === id) r.user.verified = true;
      codes.delete(id);
    },
    async putCode(id, code) {
      codes.set(id, code);
    },
    async getCode(id) {
      return codes.get(id) ?? null;
    },
    async bumpCodeAttempt(id) {
      const c = codes.get(id);
      if (c) c.attempts += 1;
    },
    async clearCode(id) {
      codes.delete(id);
    },
    async createSession(t, userId, expiresAt) {
      sessions.set(t, { userId, expiresAt });
    },
    async sessionUser(t) {
      const s = sessions.get(t);
      if (!s || s.expiresAt < Date.now()) return null;
      for (const r of users.values()) if (r.user.id === s.userId) return r.user;
      return null;
    },
    async deleteSession(t) {
      sessions.delete(t);
    },
    async getState() {
      return null;
    },
    async putState() {},
  };
}

{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender({ RESEND_API_KEY: "re", FORM_MAIL_FROM: "hi@form.app" }, fetchImpl);
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { email: "router@example.com", password: "hidden-valley" },
    cookie: null,
    secure: true,
    sendCode: send,
  });
  check("router signup succeeds when mail is delivered", res.status === 201);
  check("router sent exactly one message", calls.length === 1);
  check("router hides the code from the client", !JSON.stringify(res.body).includes("devCode"));
}

{
  const { fetchImpl } = stub(500);
  const send = makeSender({ RESEND_API_KEY: "re", FORM_MAIL_FROM: "hi@form.app" }, fetchImpl);
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { email: "failed@example.com", password: "hidden-valley" },
    cookie: null,
    secure: true,
    sendCode: send,
  });
  check("router reports a delivery failure", res.status === 502 && (res.body as any).code === "delivery_failed");
  check("failed signup starts no session", !res.cookie);
}

{
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { email: "offline@example.com", password: "hidden-valley" },
    cookie: null,
    secure: true,
  });
  check("unconfigured deployment refuses signup", res.status === 503 && (res.body as any).code === "no_delivery");
}

// --- email sign-up end to end through Plunk
{
  const { calls, fetchImpl } = stub(200);
  const send = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "FORM <hi@form.app>" }, fetchImpl);
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { email: "plunk@example.com", password: "hidden-valley" },
    cookie: null,
    secure: true,
    sendCode: send,
  });
  check("router signup succeeds when plunk queues the email", res.status === 201 && calls.length === 1 && calls[0].url === PLUNK_DEFAULT_URL);
  check("router plunk signup never reveals the code", !JSON.stringify(res.body).includes("devCode") && !String(calls[0]?.init.body).includes("devCode"));
}
{
  const { fetchImpl } = stub(401);
  const send = makeSender({ PLUNK_API_KEY: "sk_secretkey", FORM_MAIL_FROM: "FORM <hi@form.app>" }, fetchImpl);
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { email: "plunkfail@example.com", password: "hidden-valley" },
    cookie: null,
    secure: true,
    sendCode: send,
  });
  check("router reports a plunk delivery failure", res.status === 502 && (res.body as any).code === "delivery_failed" && !res.cookie);
}

// --- phone sign-up end to end through the SMS Gateway sender
{
  const { calls, fetchImpl } = stub(202);
  const send = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, fetchImpl);
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { phone: "98765 43210", password: "hidden-valley" },
    cookie: null,
    secure: true,
    sendCode: send,
  });
  check("router phone signup succeeds when the gateway queues the message", res.status === 201);
  const body = calls[0] ? JSON.parse(String(calls[0].init.body)) : null;
  check("router phone signup texts the normalised number", calls.length === 1 && body?.phoneNumbers?.[0] === "+9876543210");
  check("router phone signup never reveals the code", !JSON.stringify(res.body).includes("devCode"));
}
{
  const { fetchImpl } = stub(503);
  const send = makeSender({ SMS_GATEWAY_USERNAME: "gwuser", SMS_GATEWAY_PASSWORD: "gwpass" }, fetchImpl);
  const res = await routeAccount(memoryStore(), {
    method: "POST",
    path: "/api/auth/signup",
    body: { phone: "+919876543210", password: "hidden-valley" },
    cookie: null,
    secure: true,
    sendCode: send,
  });
  check("router reports a gateway delivery failure", res.status === 502 && (res.body as any).code === "delivery_failed");
}

console.log(`\n${pass}/${pass + fail} delivery checks passed`);
if (fail > 0) process.exit(1);

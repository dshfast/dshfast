import assert from "node:assert/strict";
import { test } from "node:test";
import { emailConfig, validateIntent } from "../src/config.ts";
import { renderEmail } from "../src/templates.ts";
import { sendProvider } from "../src/providers.ts";
import { createEmailService } from "../src/service.ts";
import { LOCALE_IDS } from "../../../boot/dshfast-locale-path/src/index.ts";

const env = { AUTH_DB: { withSession() { throw new Error("should not access D1"); } } as never,
  AUTH_BASE_URL: "https://app.example.test", EMAIL_ENABLED: "true",
  EMAIL_FROM: "Example <account@example.test>", EMAIL: { async send() { return { messageId: "fixture-accepted" }; } } };
const intent = { kind: "verify-email" as const, to: "reader@example.test", actionUrl: "https://app.example.test/api/auth/verify-email?token=fixture-secret", idempotencyKey: "fixture-secret" };

test("configuration requires explicit enablement and valid server-only settings", async () => {
  for (const candidate of [{}, { ...env, EMAIL_ENABLED: undefined }, { ...env, EMAIL_ENABLED: "false" }, { ...env, EMAIL_ENABLED: "TRUE" },
    { ...env, EMAIL: undefined }, { ...env, EMAIL: {} }, { ...env, AUTH_DB: undefined },
    { ...env, EMAIL_FROM: "ok@example.test\r\nBcc:other@example.test" }, { ...env, EMAIL_FROM: "a@example.test,b@example.test" },
    { ...env, AUTH_BASE_URL: "http://app.example.test" }, { ...env, AUTH_BASE_URL: "https://user:pass@app.example.test" },
    { ...env, AUTH_BASE_URL: "https://app.example.test/path" }]) assert.equal(emailConfig(candidate), undefined);
  assert.equal(emailConfig(env)?.sender, env.EMAIL);
  assert.ok(emailConfig({ ...env, AUTH_BASE_URL: "http://localhost:8787" }));
  const service = createEmailService();
  await assert.rejects(service.sendTransactional({}, intent), { message: "email_unavailable" });
});

test("transactional intent rejects injection, unknown kinds and off-origin links before persistence", () => {
  const config = emailConfig(env)!;
  assert.equal(validateIntent(intent, config).origin, "https://app.example.test");
  for (const overrides of [{ to: "a@example.test,b@example.test" }, { to: "a@example.test\n" }, { kind: "newsletter" },
    { actionUrl: "https://evil.example/api/auth/verify-email?token=fixture" }, { actionUrl: "javascript:alert(1)" },
    { actionUrl: "https://app.example.test/marketing" }, { actionUrl: "https://app.example.test/api/auth/verify-email" },
    { actionUrl: `${intent.actionUrl}&callbackURL=${encodeURIComponent("https://evil.example")}` },
    { actionUrl: `${intent.actionUrl}&callbackURL=${encodeURIComponent("//evil.example")}` },
    { idempotencyKey: "" }]) assert.throws(() => validateIntent({ ...intent, ...overrides } as never, config), { message: "email_invalid_intent" });
  assert.ok(validateIntent({ ...intent, kind: "reset-password", actionUrl: "https://app.example.test/api/auth/reset-password/token?callbackURL=%2Flogin" }, config));
});

test("all eight locales produce escaped HTML plus plain text without remote assets", () => {
  for (const locale of LOCALE_IDS) {
    for (const kind of ["verify-email", "reset-password"] as const) {
      const rendered = renderEmail(kind, `${intent.actionUrl}&label=%3Cscript%3E`, locale);
      assert.ok(rendered.subject.length > 0);
      assert.match(rendered.html, /&amp;label=/);
      assert.ok(rendered.text.includes("&label="));
      assert.doesNotMatch(rendered.html, /<img|<script|<link/);
    }
  }
  assert.equal(renderEmail("verify-email", intent.actionUrl, "zh-CN").subject, "验证电子邮箱");
  assert.equal(renderEmail("verify-email", intent.actionUrl, "unrecognized").subject, "Verify your email address");
});

test("native email requires a receipt and never retries ambiguous acceptance", async () => {
  const config = emailConfig(env)!;
  const message = { from: env.EMAIL_FROM, to: intent.to, ...renderEmail(intent.kind, intent.actionUrl) };
  let attempts = 0;
  const sender: SendEmail = { async send(value) {
    attempts++;
    assert.deepEqual(value, { ...message, from: { name: "Example", email: "account@example.test" } });
    return { messageId: "<fixture@sender.test>" };
  } };
  assert.equal(await sendProvider({ ...config, sender }, message), "accepted");
  assert.equal(attempts, 1);
  for (const send of [async () => ({ messageId: "" }), async () => { throw new Error("private detail"); }]) {
    assert.equal(await sendProvider({ ...config, sender: { send } }, message), "unknown");
  }
});

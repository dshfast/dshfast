import type { Context } from "@deepseek-ai/cordis";
import type { WorkerHandler } from "@dshfast/cloudflare-worker-http";
import type { AuthFace } from "@dshfast/cloudflare-worker-auth";
import type { EmailService } from "@dshfast/cloudflare-worker-email";
import { isEmailAddress } from "../../dshfast-cloudflare-worker-email/src/config.ts";
import { isSiteAdministrator } from "../../dshfast-cloudflare-worker-site-config/src/store.ts";
import { budget, publicFormReady, turnstileSiteKey, verifyPublicForm, type PublicFormEnv } from "../../dshfast-cloudflare-worker-http/src/public-form.ts";
import { digest, failure, HttpError, json, objectBody, onlyFields, sameOrigin } from "../../dshfast-cloudflare-worker-http/src/request.ts";
export const name = "@dshfast/cloudflare-worker-newsletter";
export const inject = ["http", "auth", "email"];
export const Config = undefined;
interface Env extends PublicFormEnv { NEWSLETTER_ENABLED?: string; SITE_ADMIN_USER_IDS?: string }
interface Consent { email: string; token_hash: string; state: string; expires_at: number; revision: number; operation_at: number }
const RECONCILE_DELAY = 60_000;
export function createNewsletterHandler(auth: Pick<AuthFace, "session">, mail: EmailService, send: typeof fetch = fetch): WorkerHandler {
  return async (request, input) => {
    const url = new URL(request.url), base = "/api/saas/newsletter";
    if (url.pathname !== base && !url.pathname.startsWith(`${base}/`)) return undefined;
    const env = (input ?? {}) as Env;
    try {
      const enabled = env.NEWSLETTER_ENABLED === "true", ready = enabled && !!env.AUTH_DB && publicFormReady(env) && mail.ready(env);
      if (url.pathname === `${base}/status` && request.method === "GET") return json({ enabled, ready, provider: "Cloudflare D1", turnstileSiteKey: ready ? turnstileSiteKey(env) : null });
      if (url.pathname === `${base}/reconcile`) {
        const administrator = await auth.session(request, env);
        if (!administrator) throw new HttpError(401, "unauthenticated");
        if (!isSiteAdministrator(env, administrator.id)) throw new HttpError(403, "site_admin_required");
        if (!env.AUTH_DB) throw new HttpError(503, "newsletter_unavailable");
        const db = env.AUTH_DB.withSession("first-primary");
        if (request.method === "GET") {
          const rows = await db.prepare("SELECT email,state,revision,operation_at FROM dsh_newsletter_consent WHERE state IN ('confirming','unsubscribing') ORDER BY operation_at LIMIT 100").all<Consent>();
          return json({ items: rows.results.map(row => ({ email: row.email, state: row.state, revision: row.revision,
            operationAt: row.operation_at, reconcilable: Date.now() - row.operation_at >= RECONCILE_DELAY })) });
        }
        if (request.method !== "POST") throw new HttpError(405, "method_not_allowed");
        sameOrigin(request);
        const body = await objectBody(request); onlyFields(body, ["email", "expectedRevision", "reviewedProvider"]);
        if (!isEmailAddress(body.email) || !Number.isSafeInteger(body.expectedRevision) || (body.expectedRevision as number) < 0 || body.reviewedProvider !== true) throw new HttpError(400, "invalid_reconciliation");
        const row = await db.prepare("SELECT * FROM dsh_newsletter_consent WHERE email = ?").bind(body.email.toLowerCase()).first<Consent>();
        if (!row || !["confirming", "unsubscribing"].includes(row.state) || row.revision !== body.expectedRevision) throw new HttpError(409, "newsletter_revision_conflict");
        if (Date.now() - row.operation_at < RECONCILE_DELAY) throw new HttpError(409, "newsletter_operation_in_flight");
        // Apply a recorded opt-out before settling an interrupted legacy operation.
        // A legacy confirmation alone cannot establish a verified D1 membership.
        const changes = await db.batch<{state: "confirmed" | "revoked"}>([
          db.prepare(`UPDATE dsh_newsletter_members SET state='revoked',updated_at=?
            WHERE email=? AND state='confirmed' AND EXISTS (
              SELECT 1 FROM dsh_newsletter_consent WHERE email=? AND state='unsubscribing' AND revision=? AND operation_at=?
            )`).bind(Date.now(), row.email, row.email, row.revision, row.operation_at),
          db.prepare(`UPDATE dsh_newsletter_consent SET state=CASE WHEN EXISTS (
              SELECT 1 FROM dsh_newsletter_members m WHERE m.email=dsh_newsletter_consent.email AND m.state='confirmed'
            ) THEN 'confirmed' ELSE 'revoked' END,revision=revision+1,operation_at=0
            WHERE email=? AND state=? AND revision=? AND operation_at=? RETURNING state`)
            .bind(row.email, row.state, row.revision, row.operation_at),
        ]);
        const state = changes[1]!.results[0]?.state;
        if (!state) throw new HttpError(409, "newsletter_revision_conflict");
        return json({ email: row.email, subscribed: state === "confirmed", state, revision: row.revision + 1 });
      }
      const owner = url.pathname === base ? await auth.session(request, env) : undefined;
      if (url.pathname === base && !owner) throw new HttpError(401, "unauthenticated");
      // Confirmation and authenticated opt-out do not depend on the mail sender
      // or Turnstile still being available after the confirmation email was sent.
      if (!env.AUTH_DB) throw new HttpError(503, "newsletter_unavailable");
      const db = env.AUTH_DB.withSession("first-primary");
      if (url.pathname === `${base}/subscribe` && request.method === "POST") {
        if (!ready) throw new HttpError(503, "newsletter_unavailable");
        const body = await objectBody(request); onlyFields(body, ["email", "consent", "turnstileToken", "locale"]);
        if (!isEmailAddress(body.email) || body.consent !== true || (body.locale !== undefined && (typeof body.locale !== "string" || body.locale.length > 64))) throw new HttpError(400, "invalid_subscription");
        await verifyPublicForm(request, env, "newsletter", body.turnstileToken, send);
        const email = body.email.toLowerCase();
        await budget(db, `newsletter:email:${email}`, 1, 600000);
        await db.prepare("DELETE FROM dsh_newsletter_consent WHERE local_claim=1 AND expires_at < ?").bind(Date.now()).run();
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
        const key = await digest(token), now = Date.now();
        const claim = await db.prepare(`INSERT INTO dsh_newsletter_consent (email,token_hash,state,consent_at,expires_at,revision,operation_at,local_claim) SELECT ?,?,'pending',?,?,1,0,1 WHERE NOT EXISTS (SELECT 1 FROM dsh_newsletter_members WHERE email=? AND state='confirmed')
          ON CONFLICT(email) DO UPDATE SET token_hash=excluded.token_hash,state='pending',consent_at=excluded.consent_at,expires_at=excluded.expires_at,revision=revision+1,operation_at=0,local_claim=1
          WHERE state NOT IN ('confirming','unsubscribing') RETURNING email`).bind(email, key, now, now + 86400000, email).first();
        if (claim) {
          const action = new URL("/", env.AUTH_BASE_URL); action.searchParams.set("newsletterToken", token);
          await mail.sendNotice(env, { kind: "newsletter-confirm", to: email, actionUrl: action.href,
            locale: typeof body.locale === "string" ? body.locale : undefined, idempotencyKey: key });
        }
        return json({ accepted: true }, 202);
      }
      if (url.pathname === `${base}/confirm` && request.method === "POST") {
        sameOrigin(request);
        const body = await objectBody(request); onlyFields(body, ["token"]);
        if (typeof body.token !== "string" || !/^[a-f\d]{64}$/u.test(body.token)) throw new HttpError(400, "invalid_confirmation");
        const hash = await digest(body.token);
        const now = Date.now();
        // D1 batches are atomic across Worker isolates. A repeated click reads
        // the existing membership; an opt-out invalidates its token in one batch.
        const results = await db.batch([
          db.prepare(`INSERT INTO dsh_newsletter_members(email,state,consent_at,updated_at)
            SELECT email,'confirmed',consent_at,? FROM dsh_newsletter_consent
            WHERE local_claim=1 AND token_hash=? AND state='pending' AND expires_at>?
            ON CONFLICT(email) DO UPDATE SET state='confirmed',consent_at=excluded.consent_at,updated_at=excluded.updated_at
            WHERE state='revoked'`).bind(now, hash, now),
          db.prepare("UPDATE dsh_newsletter_consent SET state='confirmed',revision=revision+1 WHERE local_claim=1 AND token_hash=? AND state='pending' AND expires_at>?").bind(hash,now),
          db.prepare(`SELECT m.email FROM dsh_newsletter_members m JOIN dsh_newsletter_consent c ON c.email=m.email
            WHERE c.local_claim=1 AND c.token_hash=? AND c.expires_at>? AND c.state='confirmed' AND m.state='confirmed'`).bind(hash,now),
        ]);
        if (results[2]!.results.length !== 1) throw new HttpError(400, "invalid_confirmation");
        return json({ subscribed: true });
      }
      if (url.pathname !== base) throw new HttpError(404, "not_found");
      const user = owner!;
      if (user.emailVerified !== true) throw new HttpError(403, "email_verification_required");
      const email = user.email.toLowerCase();
      if (request.method === "GET") {
        const member = await db.prepare("SELECT state FROM dsh_newsletter_members WHERE email=?").bind(email).first<{state: string}>();
        return json({ subscribed: member?.state === "confirmed" });
      }
      if (request.method !== "DELETE") throw new HttpError(405, "method_not_allowed");
      sameOrigin(request);
      const now = Date.now();
      await db.batch([
        db.prepare(`INSERT INTO dsh_newsletter_members(email,state,consent_at,updated_at) VALUES (?,'revoked',0,?)
          ON CONFLICT(email) DO UPDATE SET state='revoked',updated_at=excluded.updated_at WHERE state!='revoked'`).bind(email,now),
        db.prepare("UPDATE dsh_newsletter_consent SET state='revoked',revision=revision+1,operation_at=0 WHERE email=? AND state!='revoked'").bind(email),
      ]);
      return json({ ok: true });
    } catch (error) { return failure(error); }
  };
}
export function apply(ctx: Context): void { ctx.effect(() => ctx.http.use(createNewsletterHandler(ctx.auth, ctx.email), 28), "dshfast: confirmed subscriptions"); }

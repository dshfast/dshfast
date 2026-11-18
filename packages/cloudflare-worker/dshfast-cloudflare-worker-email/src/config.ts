import { isEmailAddress, senderMailbox } from "./mailbox.ts";
export { isEmailAddress } from "./mailbox.ts";
import { EmailError, type EmailConfig, type EmailEnv, type TransactionalEmail } from "./types.ts";

const CONTROL = /[\u0000-\u001f\u007f]/u;
/** Strict explicit enablement; malformed settings never select a fallback provider. */
export function emailConfig(env: unknown): EmailConfig | undefined {
  const typed = (env ?? {}) as EmailEnv;
  if (typed.EMAIL_ENABLED !== "true" || typed.AUTH_DB === undefined || typeof typed.AUTH_DB.withSession !== "function"
    || typeof typed.EMAIL_FROM !== "string" || !senderMailbox(typed.EMAIL_FROM) || typeof typed.AUTH_BASE_URL !== "string") return undefined;
  let base: URL;
  try { base = new URL(typed.AUTH_BASE_URL); } catch { return undefined; }
  if (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))) return undefined;
  if (base.username || base.password || base.search || base.hash || base.pathname !== "/") return undefined;
  if (typeof typed.EMAIL?.send !== "function") return undefined;
  return { database: typed.AUTH_DB, origin: base.origin, from: typed.EMAIL_FROM, provider: "cloudflare", sender: typed.EMAIL };
}

/** Allow one valid mailbox and a same-origin credential link; consumers own recipient authorization. */
export function validateIntent(input: TransactionalEmail, config: EmailConfig): URL {
  if (!input || !["verify-email", "reset-password"].includes(input.kind) || !isEmailAddress(input.to)
    || typeof input.idempotencyKey !== "string" || input.idempotencyKey.length < 1 || input.idempotencyKey.length > 4096
    || CONTROL.test(input.idempotencyKey) || typeof input.actionUrl !== "string" || input.actionUrl.length > 8192
    || CONTROL.test(input.actionUrl) || (input.locale !== undefined && (typeof input.locale !== "string" || input.locale.length > 64))) {
    throw new EmailError("email_invalid_intent");
  }
  try {
    const url = new URL(input.actionUrl);
    if (url.origin !== config.origin || url.username || url.password || url.hash) throw new Error();
    const validPath = input.kind === "verify-email" ? url.pathname === "/api/auth/verify-email"
      : /^\/api\/auth\/reset-password\/[^/]+$/u.test(url.pathname);
    if (!validPath) throw new Error();
    if (input.kind === "verify-email" && !url.searchParams.get("token")) throw new Error();
    for (const callback of url.searchParams.getAll("callbackURL")) {
      const target = new URL(callback, config.origin);
      if (target.origin !== config.origin || target.username || target.password) throw new Error();
    }
    return url;
  } catch { throw new EmailError("email_invalid_intent"); }
}

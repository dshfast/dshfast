/** Explicit account-provisioning policy; DshFast disables public registration by default. */
export interface AuthPolicyEnv {
  readonly AUTH_SIGNUP_ENABLED?: string;
  readonly AUTH_REGISTRATION_TOKEN?: string;
}

/** Retired public fixture credentials must never authorize existing cookies either. */
export async function isBlockedIdentity(user: { username?: string | null; email?: string | null; name?: string | null }): Promise<boolean> {
  const normalize = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
  const username = normalize(user.username);
  const email = normalize(user.email);
  if (username === "dshfastacceptance" || email === "dshfastacceptance@example.com") return true;
  // Deny the exact historical public fixture, including on existing cookies. Other acceptance accounts remain usable.
  const matches = async (value: string, fingerprint: string): Promise<boolean> => {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("") === fingerprint;
  };
  return (username.endsWith("acceptance") && await matches(username, "5f57eb2ab412ce689c16e412258aee48a2b28307707f0884987e002bbe24fca8"))
    || (email.endsWith("acceptance@example.com") && await matches(email, "32243a182604051a23ea50e8725261ae94306ce8ba1ddb0853d8c3cf82bab250"));
}

function tokenMatches(actual: string | null, expected: string | undefined): boolean {
  if (actual === null || expected === undefined || expected.length < 32) return false;
  let difference = actual.length ^ expected.length;
  for (let index = 0; index < expected.length; index += 1) difference |= (actual.charCodeAt(index) || 0) ^ expected.charCodeAt(index);
  return difference === 0;
}

/** Only the enabled boolean is public; provisioning credentials never reach browser state. */
export function authPolicy(env: AuthPolicyEnv): { signUpEnabled: boolean } {
  return { signUpEnabled: env.AUTH_SIGNUP_ENABLED === "true" };
}

/** Return a denial/policy response before initializing Better Auth, otherwise continue. */
export async function authPolicyResponse(request: Request, env: AuthPolicyEnv): Promise<Response | undefined> {
  const path = new URL(request.url).pathname.replace(/\/+$/u, "");
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
  if (path === "/api/auth-policy") return request.method === "GET" || request.method === "HEAD"
    ? json(authPolicy(env)) : json({ error: "method_not_allowed" }, 405);
  if (request.method !== "POST" || !["/api/auth/sign-up/email", "/api/auth/sign-in/username", "/api/auth/sign-in/email"].includes(path)) return undefined;
  const body = await request.clone().json().catch(() => undefined);
  if (typeof body === "object" && body !== null && await isBlockedIdentity(body)) return json({ error: "account_unavailable", message: "This retired public test account is disabled" }, 403);
  if (path === "/api/auth/sign-up/email" && !authPolicy(env).signUpEnabled && !tokenMatches(request.headers.get("x-dsh-registration-token"), env.AUTH_REGISTRATION_TOKEN)) {
    return json({ error: "registration_disabled", message: "Public registration is disabled" }, 403);
  }
  return undefined;
}

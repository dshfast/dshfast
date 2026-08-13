/**
 * Cloudflare Workers `/api` wire transport plugin (`cloudflare:worker:wire-rpc`).
 * Applies the official `@deepseek-ai/dsh-client-connection` browser trust fence
 * (`isTrustedApiRequest`) and routes unary RPC, Typert Remote RPC, and WebSocket
 * downlinks (`/api/events/mux`, `/api/events/host`) into the SessionHost Durable Object.
 */
import type { Context } from "@deepseek-ai/cordis";
import { API_PATH } from "@deepseek-ai/dsh-client-connection/src/api-path.ts";
import { assertTrustedAuthority, isTrustedApiRequest } from "@deepseek-ai/dsh-client-connection/src/api-request-trust.ts";
import { resolveRequestAuthority } from "@dshfast/cloudflare-worker-http/request-origin";
import type {} from "@dshfast/cloudflare-worker-http";
import type {} from "@dshfast/cloudflare-worker-session-host";

export const name = "cloudflare-worker-wire-rpc";
export const inject = ["http", "sessionHostGateway"];

function configuredTrustedHosts(request: Request, env: Record<string, unknown>): string[] {
  const list: string[] = [];
  const raw = typeof env.TRUSTED_HOSTS === "string" ? env.TRUSTED_HOSTS : "";
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    assertTrustedAuthority(trimmed);
    list.push(trimmed);
  }
  // In Cloudflare Workers, the Worker's own URL authority is the bound deployment host
  // when explicitly configured or served over Workers URLs; preserve Host==URL.host check.
  const urlHost = new URL(request.url).host;
  if (urlHost && !list.includes(urlHost)) {
    try {
      assertTrustedAuthority(urlHost);
      list.push(urlHost);
    } catch {}
  }
  return list;
}

export function apply(ctx: Context): void {
  ctx.effect(
    () =>
      ctx.http.use(async (request, env) => {
        const url = new URL(request.url);
        if (url.pathname !== API_PATH && !url.pathname.startsWith(`${API_PATH}/`)) {
          return undefined;
        }

        const authority = resolveRequestAuthority(request);
        const headersObj: Record<string, string> = {};
        request.headers.forEach((v, k) => {
          headersObj[k.toLowerCase()] = v;
        });
        headersObj.host ??= authority;

        const trusted = configuredTrustedHosts(request, env);
        if (!isTrustedApiRequest({ headers: headersObj }, trusted)) {
          return new Response("forbidden", { status: 403 });
        }

        return ctx.sessionHostGateway.forward(request, env);
      }),
    "cloudflare-worker-wire-rpc: /api gateway",
  );
}

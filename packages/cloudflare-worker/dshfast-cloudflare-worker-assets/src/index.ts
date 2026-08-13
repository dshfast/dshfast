/**
 * Cloudflare Workers static assets fallback plugin (`ASSETS` binding +
 * `window.__DSH_BOOT__` injection tap), mirroring `@deepseek-ai/dsh-host-frontend-static`
 * and `@deepseek-ai/dsh-client-modules` boot-manifest injection semantics.
 */
import type { Context } from "@deepseek-ai/cordis";
import type { WebBootGraph } from "@deepseek-ai/dsh-client-modules/client";
import type {} from "@dshfast/cloudflare-worker-http";

export const name = "cloudflare-worker-assets";
export const inject = ["http"];

export interface AssetsConfig {
  readonly bootGraph: WebBootGraph;
}

interface AssetsFetcher {
  fetch(input: Request | URL | string): Promise<Response>;
}

/** Escape `</script` and U+2028/U+2029 identically to upstream boot-manifest injection. */
export function injectBootManifest(html: string, graph: WebBootGraph): string {
  const json = JSON.stringify(graph)
    .replace(/</gu, "\\u003c")
    .replace(/\u2028/gu, "\\u2028")
    .replace(/\u2029/gu, "\\u2029");
  const tag = `<script>window.__DSH_BOOT__=${json};</script>`;
  const headClose = html.indexOf("</head>");
  if (headClose !== -1) {
    return `${html.slice(0, headClose)}${tag}${html.slice(headClose)}`;
  }
  return `${tag}${html}`;
}

function looksLikeAssetPath(pathname: string): boolean {
  if (pathname.startsWith("/assets/") || pathname.startsWith("/plugins/")) return true;
  const lastSegment = pathname.split("/").pop() ?? "";
  return lastSegment.includes(".") && !lastSegment.endsWith(".html");
}

export function apply(ctx: Context, config: AssetsConfig): void {
  ctx.effect(
    () => ctx.http.tapIndex((html) => injectBootManifest(html, config.bootGraph)),
    "cloudflare-worker-assets: boot manifest injection",
  );

  ctx.effect(
    () =>
      ctx.http.registerFallback(async (request, env) => {
        const url = new URL(request.url);
        if (url.pathname.startsWith("/api/")) {
          return new Response("not found", { status: 404 });
        }
        if (request.method !== "GET" && request.method !== "HEAD") {
          return new Response("method not allowed", { status: 405 });
        }

        const assets = env.ASSETS as AssetsFetcher | undefined;
        if (!assets) {
          return new Response("ASSETS binding not configured", { status: 503 });
        }

        let response = await assets.fetch(request);
        if (response.status === 404 && !looksLikeAssetPath(url.pathname)) {
          const indexUrl = new URL("/index.html", url.origin);
          response = await assets.fetch(new Request(indexUrl, { method: request.method, headers: request.headers }));
        }

        const contentType = response.headers.get("content-type") ?? "";
        if (response.ok && contentType.includes("text/html")) {
          const rawHtml = await response.text();
          const transformed = ctx.http.applyIndexTaps(rawHtml, request, env);
          const headers = new Headers(response.headers);
          headers.set("content-type", "text/html; charset=utf-8");
          headers.set("cache-control", "no-cache");
          return new Response(request.method === "HEAD" ? null : transformed, {
            status: response.status,
            headers,
          });
        }

        return response;
      }),
    "cloudflare-worker-assets: fallback seat",
  );
}

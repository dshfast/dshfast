/** Worker plugin: static asset fallback for the built client. */
import type { Context } from "@deepseek-ai/cordis";

interface AssetEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** The public login accepts a locale hint or a same-origin return destination. */
function chineseDocument(url: URL): boolean {
  const chinesePath = (path: string) => /^\/zh(?:\/|$)/u.test(path);
  if (url.pathname !== "/login") return chinesePath(url.pathname);
  const hint = url.searchParams.get("locale");
  if (hint) return /^zh(?:-|$)/iu.test(hint);
  const next = url.searchParams.get("next");
  return next !== null && chinesePath(next.split(/[?#]/u, 1)[0] ?? "");
}

export const name = "@dshfast/cloudflare-worker-assets";
export const inject = ["http"];
export const Config = undefined;

export function apply(ctx: Context): void {
  ctx.effect(
    () => ctx.http.use(async (request, env) => {
      const url = new URL(request.url);
      const { pathname } = url;
      if (pathname.startsWith("/api/") || pathname === "/plugins/events") return undefined;
      const response = await (env as AssetEnv).ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      const isHtml = response.headers.get("content-type")?.split(";")[0]?.trim() === "text/html";
      if (isHtml || pathname === "/" || pathname.endsWith(".html") || pathname.endsWith(".webmanifest")) {
        // Only the SPA shell can outlive its hashed asset bundle.
        headers.set("cache-control", "no-store, no-cache, must-revalidate");
      } else if (pathname.startsWith("/assets/")) {
        // Vite content-hashed assets are immutable.
        headers.set("cache-control", "public, max-age=31536000, immutable");
      }
      const chinese = isHtml && response.ok && chineseDocument(url);
      if (chinese) {
        headers.delete("content-length");
        headers.delete("etag");
      }
      const asset = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      if (!chinese || request.method === "HEAD") return asset;
      return new HTMLRewriter().on("html", { element(element) { element.setAttribute("lang", "zh"); } }).transform(asset);
    }),
    "dshfast: static assets",
  );
}

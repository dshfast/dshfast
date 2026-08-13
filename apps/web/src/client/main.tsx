/**
 * Official DeepSeek Harness Web UI browser entry over Cloudflare Workers.
 * Mounts `@deepseek-ai/dsh-client-web`'s `AppWebEntry` and delivers the
 * official `dsh.client` plugin roster through Vite code-split chunks registered
 * on `window.__ModuleLoader__`.
 */
import type { DshWindow } from "@deepseek-ai/dsh-client-modules/client";
import { AppWebEntry } from "@deepseek-ai/dsh-client-web";
import { bootGraph, clientLoaders } from "virtual:dsh-client-composition";

const dshWindow = window as unknown as DshWindow;
dshWindow.__DSH_BOOT__ ??= bootGraph;

function pluginIdFromBundleUrl(url: string): string {
  const parsed = new URL(url, window.location.origin);
  const prefix = "/plugins/";
  const suffix = "/client.js";
  if (!parsed.pathname.startsWith(prefix) || !parsed.pathname.endsWith(suffix)) {
    throw new Error(`client-composition: unrecognized plugin bundle url "${url}"`);
  }
  return decodeURIComponent(parsed.pathname.slice(prefix.length, -suffix.length));
}

const el = document.getElementById("root");
if (el === null) throw new Error("web app: missing #root");

void new AppWebEntry(el, {
  loadBundle: async (url) => {
    const id = pluginIdFromBundleUrl(url);
    const load = clientLoaders[id];
    if (load === undefined) {
      throw new Error(`client-composition: no statically composed client bundle for "${id}"`);
    }
    const mod = await load();
    const sink = dshWindow.__ModuleLoader__;
    if (sink === undefined) {
      throw new Error("client-composition: window.__ModuleLoader__ missing during loadBundle");
    }
    sink.load({
      id,
      factory: () => mod,
    });
  },
}).run();

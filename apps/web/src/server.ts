/**
 * Cloudflare Worker entrypoint (`apps/web/src/server.ts`).
 * Assembles the 4-plugin Workers edge plane (`http`, `session-host`, `wire-rpc`,
 * `assets`) on Cordis and exports `SessionHostObject` for Durable Object SQLite.
 */
import { Context } from "@deepseek-ai/cordis";
import * as WorkerAssetsPlugin from "@dshfast/cloudflare-worker-assets";
import * as WorkerHttpPlugin from "@dshfast/cloudflare-worker-http";
import * as WorkerSessionHostPlugin from "@dshfast/cloudflare-worker-session-host";
import { SessionHostObject } from "@dshfast/cloudflare-worker-session-host";
import * as WorkerWireRpcPlugin from "@dshfast/cloudflare-worker-wire-rpc";
import { bootStaticPlugins } from "@dshfast/plugin-loader-static";
import { bootGraph } from "virtual:dsh-worker-boot-graph";

export { SessionHostObject };

let edgeReady: Promise<Context> | undefined;

function getEdgeContext(): Promise<Context> {
  if (!edgeReady) {
    edgeReady = (async () => {
      const ctx = new Context();
      await bootStaticPlugins(ctx, {
        entries: [
          { id: "http", name: "@dshfast/cloudflare-worker-http" },
          { id: "session-host", name: "@dshfast/cloudflare-worker-session-host" },
          { id: "wire-rpc", name: "@dshfast/cloudflare-worker-wire-rpc" },
          { id: "assets", name: "@dshfast/cloudflare-worker-assets", config: { bootGraph } },
        ],
        modules: {
          "@dshfast/cloudflare-worker-http": { load: () => WorkerHttpPlugin },
          "@dshfast/cloudflare-worker-session-host": { load: () => WorkerSessionHostPlugin },
          "@dshfast/cloudflare-worker-wire-rpc": { load: () => WorkerWireRpcPlugin },
          "@dshfast/cloudflare-worker-assets": { load: () => WorkerAssetsPlugin },
        },
      });
      return ctx;
    })();
  }
  return edgeReady;
}

export default {
  async fetch(request: Request, env: Record<string, unknown>): Promise<Response> {
    const ctx = await getEdgeContext();
    const http = ctx.get("http");
    if (!http) throw new Error("worker-http service not active");
    return http.dispatch(request, env);
  },
};

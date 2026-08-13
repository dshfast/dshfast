/**
 * Cloudflare Workers HTTP dispatch service (`ctx.http`), replacing the
 * `node:http` socket carrier `@deepseek-ai/dsh-host-webserver` while preserving
 * ordered route handlers and `index.html` boot-manifest transform taps.
 */
import { Context, Service } from "@deepseek-ai/cordis";

export type WorkerHandler = (request: Request, env: Record<string, unknown>) => Promise<Response | undefined> | Response | undefined;
export type IndexTap = (html: string, request: Request, env: Record<string, unknown>) => string;

declare module "@deepseek-ai/cordis" {
  interface Context {
    http: WorkerHttp;
  }
}

export const name = "cloudflare-worker-http";

export class WorkerHttp extends Service {
  private readonly handlers: WorkerHandler[] = [];
  private readonly indexTaps: IndexTap[] = [];
  private fallback: WorkerHandler | undefined;

  constructor(ctx: Context) {
    super(ctx, "http");
  }

  use(handler: WorkerHandler): () => void {
    this.handlers.push(handler);
    return () => {
      const idx = this.handlers.indexOf(handler);
      if (idx >= 0) this.handlers.splice(idx, 1);
    };
  }

  registerFallback(handler: WorkerHandler): () => void {
    if (this.fallback !== undefined) {
      throw new Error("worker-http: fallback handler already registered");
    }
    this.fallback = handler;
    return () => {
      if (this.fallback === handler) this.fallback = undefined;
    };
  }

  tapIndex(transform: IndexTap): () => void {
    this.indexTaps.push(transform);
    return () => {
      const idx = this.indexTaps.indexOf(transform);
      if (idx >= 0) this.indexTaps.splice(idx, 1);
    };
  }

  applyIndexTaps(html: string, request: Request, env: Record<string, unknown>): string {
    let out = html;
    for (const tap of this.indexTaps) out = tap(out, request, env);
    return out;
  }

  async dispatch(request: Request, env: Record<string, unknown>): Promise<Response> {
    for (const handler of this.handlers) {
      const response = await handler(request, env);
      if (response !== undefined) return response;
    }
    if (this.fallback !== undefined) {
      const response = await this.fallback(request, env);
      if (response !== undefined) return response;
    }
    return new Response("not found", { status: 404 });
  }
}

export function apply(ctx: Context): void {
  new WorkerHttp(ctx);
}

export default WorkerHttp;

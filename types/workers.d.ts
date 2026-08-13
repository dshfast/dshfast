declare module "cloudflare:workers" {
  export class DurableObject<Env = Record<string, unknown>> {
    protected readonly ctx: DurableObjectState;
    protected readonly env: Env;
    constructor(ctx: DurableObjectState, env: Env);
    fetch(request: Request): Promise<Response> | Response;
  }
}

interface DurableObjectState {
  readonly id: { toString(): string; name?: string };
  readonly storage: unknown;
  waitUntil(promise: Promise<unknown>): void;
}

declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket & { accept(): void };
}

interface ResponseInit {
  webSocket?: WebSocket;
}

declare module "virtual:dsh-client-composition" {
  import type { WebBootGraph } from "@deepseek-ai/dsh-client-modules/client";
  export const bootGraph: WebBootGraph;
  export const clientLoaders: Readonly<Record<string, () => Promise<Record<string, unknown>>>>;
}

declare module "virtual:dsh-worker-boot-graph" {
  import type { WebBootGraph } from "@deepseek-ai/dsh-client-modules/client";
  export const bootGraph: WebBootGraph;
}

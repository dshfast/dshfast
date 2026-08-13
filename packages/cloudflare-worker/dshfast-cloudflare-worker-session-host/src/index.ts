/**
 * Worker-side SessionHost binding gateway (`ctx.sessionHostGateway`) and
 * Durable Object export (`SessionHostObject`).
 */
import { Context, Service } from "@deepseek-ai/cordis";

export { SessionHostObject } from "./durable-object.ts";
export { SqliteSessionPersistence, SCHEMA_VERSION } from "./persistence/index.ts";
export { doSqlite, type DoSqlStorage, type SqliteLike } from "./sqlite.ts";

interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}

declare module "@deepseek-ai/cordis" {
  interface Context {
    sessionHostGateway: SessionHostGateway;
  }
}

export const name = "cloudflare-worker-session-host";

export class SessionHostGateway extends Service {
  constructor(ctx: Context) {
    super(ctx, "sessionHostGateway");
  }

  async forward(request: Request, env: Record<string, unknown>): Promise<Response> {
    const namespace = env.SESSION_HOST as DurableObjectNamespaceLike | undefined;
    if (!namespace) {
      return new Response("SESSION_HOST Durable Object binding not configured", { status: 503 });
    }
    const generation = typeof env.SESSION_HOST_GENERATION === "string" && env.SESSION_HOST_GENERATION.length > 0
      ? env.SESSION_HOST_GENERATION
      : "default";
    const stub = namespace.get(namespace.idFromName(generation));
    return stub.fetch(request);
  }
}

export function apply(ctx: Context): void {
  new SessionHostGateway(ctx);
}

export default SessionHostGateway;

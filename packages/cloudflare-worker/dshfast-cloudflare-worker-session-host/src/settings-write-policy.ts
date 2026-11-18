import { deepseekEndpoint } from "../../../boot/dshfast-model-declarations/src/index.ts";

/** Deployment-owned settings write policy shared by every Host write boundary. */

/** One settings mutation operation, structurally compatible with the Host store. */
export interface SettingsWriteOperation {
  readonly op: "set" | "unset";
  readonly path: readonly string[];
  readonly value?: unknown;
}

/**
 * Reject writes to fields this deployment's runtime does not consume.
 * Root-level set/delete is rejected too: it would implicitly delete durable
 * historical managed values or silently rewrite the whole managed section.
 * @param endpoint - diagnostic label for the calling boundary.
 * @param ns - settings namespace.
 * @param ops - complete mutation operations.
 */
export function assertSettingsWriteSupported(endpoint: string, ns: string, ops: readonly SettingsWriteOperation[]): void {
  if (ns === "llm-cloudflare-gateway") throw unsupported(endpoint, ns, "operator-managed Cloudflare AI Gateway settings");
  if (ns === "llm-deepseek") {
    for (const op of ops) {
      if (op.op !== "set") continue;
      if (op.path[0] === "baseURL") {
        if (op.path.length !== 1) throw unsupported(endpoint, ns, "baseURL");
        deepseekEndpoint(op.value);
      } else if (op.path.length === 0 && op.value && typeof op.value === "object" && "baseURL" in op.value) {
        deepseekEndpoint(op.value.baseURL);
      }
    }
  }
}

/** Reject update patches that target a fixed field. */
export function assertSettingsPatchSupported(endpoint: string, ns: string, patch: Readonly<Record<string, unknown>>): void {
  if (ns === "llm-cloudflare-gateway") throw unsupported(endpoint, ns, "operator-managed Cloudflare AI Gateway settings");
  if (ns === "llm-deepseek" && "baseURL" in patch) deepseekEndpoint(patch.baseURL);
}

function unsupported(endpoint: string, ns: string, field: string): Error & { code: string } {
  const error = new Error(`${endpoint}: ${ns}.${field} is fixed by this deployment's model route`) as Error & { code: string };
  error.code = "settings/unsupported";
  return error;
}

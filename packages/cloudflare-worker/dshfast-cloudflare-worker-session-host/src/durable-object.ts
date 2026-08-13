/**
 * Cloudflare Durable Object (`SessionHostObject`) hosting the official
 * DeepSeek Harness Host Cordis composition over Durable Object SQLite and
 * native Cloudflare `WebSocketPair` downlinks.
 */
import { Context } from "@deepseek-ai/cordis";
import * as TimerPlugin from "@deepseek-ai/cordis-plugin-timer";
import * as AgentPlugin from "@deepseek-ai/dsh-agent";
import * as AgentDefaultModelPlugin from "@deepseek-ai/dsh-agent-default-model";
import * as AgentLoopPlugin from "@deepseek-ai/dsh-agent-loop";
import * as ApiGatewayPlugin from "@deepseek-ai/dsh-api-gateway";
import { HOST_EVENTS_PATH, MUX_EVENTS_PATH } from "@deepseek-ai/dsh-client-connection/src/api-path.ts";
import { HostConnectionService } from "@deepseek-ai/dsh-client-connection/src/rpc-host.ts";
import * as ClientLocaleHostPlugin from "@deepseek-ai/dsh-client-locale";
import * as ClientUiConversationHostPlugin from "@deepseek-ai/dsh-client-ui-conversation";
import * as ClientUiSettingsGeneralHostPlugin from "@deepseek-ai/dsh-client-ui-settings-general";
import * as ClientUiThemeHostPlugin from "@deepseek-ai/dsh-client-ui-theme";
import * as CommandCompactPlugin from "@deepseek-ai/dsh-command-compact";
import * as CommandFeedbackPlugin from "@deepseek-ai/dsh-command-feedback";
import * as CommandGoalPlugin from "@deepseek-ai/dsh-command-goal";
import * as CommandsPlugin from "@deepseek-ai/dsh-commands";
import { TYPERT as commandsTypert } from "@deepseek-ai/dsh-commands/typert";
import * as CompactionBasicPlugin from "@deepseek-ai/dsh-compaction-basic";
import * as CompactionToolResultPrunerPlugin from "@deepseek-ai/dsh-compaction-tool-result-pruner";
import * as CordisHostRunnerPlugin from "@deepseek-ai/dsh-cordis-host-runner";
import { TYPERT as cordisHostRunnerTypert } from "@deepseek-ai/dsh-cordis-host-runner/typert";
import * as GoalPlugin from "@deepseek-ai/dsh-goal";
import { TYPERT as goalTypert } from "@deepseek-ai/dsh-goal/typert";
import * as GoalRoundDriverPlugin from "@deepseek-ai/dsh-goal-round-driver";
import * as ApiProxyPlugin from "@deepseek-ai/dsh-host-apiproxy";
import { RpcId, toFetchHandler, type ApiProxy, type HostFrame, type MuxFrame, type RpcRequest, type ServerRequest } from "@deepseek-ai/dsh-host-apiproxy";
import * as PluginInventoryPlugin from "@deepseek-ai/dsh-host-plugin-inventory";
import { TYPERT as pluginInventoryTypert } from "@deepseek-ai/dsh-host-plugin-inventory/typert";
import * as JobsLocalPlugin from "@deepseek-ai/dsh-jobs-local";
import * as LlmPlugin from "@deepseek-ai/dsh-llm";
import * as LlmDeepSeekPlugin from "@deepseek-ai/dsh-llm-deepseek";
import * as LlmPiAiPlugin from "@deepseek-ai/dsh-llm-pi-ai";
import * as LlmRetryPlugin from "@deepseek-ai/dsh-llm-retry";
import * as MessageFeedbackPlugin from "@deepseek-ai/dsh-message-feedback";
import { TYPERT as messageFeedbackTypert } from "@deepseek-ai/dsh-message-feedback/typert";
import * as PermissionPresetsPlugin from "@deepseek-ai/dsh-permission-presets";
import * as PlanModePlugin from "@deepseek-ai/dsh-plan-mode";
import * as SessionPlugin from "@deepseek-ai/dsh-session";
import * as SessionLogExportPlugin from "@deepseek-ai/dsh-session-log-export";
import * as SessionProjectionPlugin from "@deepseek-ai/dsh-session-projection";
import * as SessionProjectionCachePlugin from "@deepseek-ai/dsh-session-projection-cache";
import * as SessionStatsPlugin from "@deepseek-ai/dsh-session-stats";
import * as SessionTitlePlugin from "@deepseek-ai/dsh-session-title";
import * as SessionTitleFirstPromptLlmPlugin from "@deepseek-ai/dsh-session-title-first-prompt-llm";
import * as SkillPlugin from "@deepseek-ai/dsh-skill";
import * as StoragePlugin from "@deepseek-ai/dsh-storage";
import * as StorageDomainPlugin from "@deepseek-ai/dsh-storage-domain";
import * as SubagentPlugin from "@deepseek-ai/dsh-subagent";
import * as SystemPromptPlugin from "@deepseek-ai/dsh-system-prompt";
import * as TokenMeterPlugin from "@deepseek-ai/dsh-token-meter";
import * as ToolGoalPlugin from "@deepseek-ai/dsh-tool-goal";
import * as ToolTodoPlugin from "@deepseek-ai/dsh-tool-todo";
import * as ToolsPlugin from "@deepseek-ai/dsh-tools";
import * as TypertRegistryPlugin from "@deepseek-ai/dsh-typert-registry";
import * as UserApprovalPlugin from "@deepseek-ai/dsh-user-approval";
import * as UserQuestionsPlugin from "@deepseek-ai/dsh-user-questions";
import * as WebPlugin from "@deepseek-ai/dsh-web";
import * as WebSearchDeepSeekPlugin from "@deepseek-ai/dsh-web-search-deepseek";
import * as WorkspacePlugin from "@deepseek-ai/dsh-workspace";
import { bootStaticPlugins } from "@dshfast/plugin-loader-static";
import { DurableObject } from "cloudflare:workers";
import {
  DisabledSearchSessionQuery,
  DoAttachmentStore,
  DoCredentialProvider,
  DoSettingsProvider,
  WorkersDirectoryPicker,
  registerDoSqliteStorage,
} from "./host-services.ts";
import { SqliteSessionPersistence } from "./persistence/index.ts";
import { doSqlite, type DoSqlStorage } from "./sqlite.ts";
import { workerVfs } from "./vfs.ts";

interface HostRuntime {
  readonly ctx: Context;
  readonly credentials: DoCredentialProvider;
  readonly apiProxy: ApiProxy;
  readonly sharedFetch: { fetch(request: Request): Promise<Response> };
}

type Frame = MuxFrame | HostFrame;

function toServerRequest(frame: RpcRequest<Frame>): ServerRequest {
  return {
    type: "server-request",
    rpcId: frame.rpcId,
    method: frame.payload.type,
    payload: frame.payload,
  };
}

function failureFrame(error: unknown): RpcRequest<Frame> {
  return {
    rpcId: RpcId(crypto.randomUUID()),
    payload: {
      type: "stream/error",
      error: { code: "internal", message: String(error), details: {} },
    },
  };
}

function acceptWebSocketDownlink<F extends Frame>(
  request: Request,
  openStream: (signal: AbortSignal) => AsyncIterable<RpcRequest<F>>,
): Response {
  if ((request.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") {
    return new Response("upgrade required", {
      status: 426,
      headers: { connection: "Upgrade", upgrade: "websocket" },
    });
  }

  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();

  const abort = new AbortController();
  server.addEventListener("close", () => abort.abort());
  server.addEventListener("error", () => abort.abort());
  server.addEventListener("message", () => {
    try {
      server.close(1008, "downlink only");
    } catch {}
    abort.abort();
  });

  void (async () => {
    try {
      for await (const frame of openStream(abort.signal)) {
        if (abort.signal.aborted) break;
        server.send(JSON.stringify(toServerRequest(frame)));
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        try {
          server.send(JSON.stringify(toServerRequest(failureFrame(error))));
        } catch {}
      }
    } finally {
      abort.abort();
      try {
        server.close(1000, "stream ended");
      } catch {}
    }
  })();

  return new Response(null, { status: 101, webSocket: client });
}

export class SessionHostObject extends DurableObject<Record<string, unknown>> {
  private readonly ready: Promise<HostRuntime>;

  constructor(ctx: DurableObjectState, env: Record<string, unknown>) {
    super(ctx, env);
    this.ready = this.bootHost(ctx.storage as unknown as DoSqlStorage, env);
  }

  private async bootHost(storage: DoSqlStorage, initialEnv: Record<string, unknown>): Promise<HostRuntime> {
    const db = doSqlite(storage);
    workerVfs.attachDatabase(db);

    const cordis = new Context();
    let credentials!: DoCredentialProvider;
    let persistence!: SqliteSessionPersistence;

    const deepseekBaseUrl =
      typeof initialEnv.DEEPSEEK_BASE_URL === "string" && initialEnv.DEEPSEEK_BASE_URL.length > 0
        ? initialEnv.DEEPSEEK_BASE_URL
        : undefined;

    await bootStaticPlugins(cordis, {
      entries: [
        { id: "timer", name: "@deepseek-ai/cordis-plugin-timer" },
        { id: "typert", name: "@deepseek-ai/dsh-typert-registry" },
        { id: "typert-static", name: "dshfast:worker-typert-static" },
        { id: "connection-host", name: "dshfast:worker-connection-host" },
        { id: "typert-gateway", name: "@deepseek-ai/dsh-api-gateway" },
        { id: "storage", name: "@deepseek-ai/dsh-storage" },
        { id: "storage-sqlite-do", name: "dshfast:worker-storage-sqlite" },
        { id: "storage-domain", name: "@deepseek-ai/dsh-storage-domain", config: { backend: "sqlite" } },
        { id: "settings", name: "dshfast:worker-settings" },
        { id: "locale", name: "@deepseek-ai/dsh-client-locale" },
        { id: "ui-theme", name: "@deepseek-ai/dsh-client-ui-theme" },
        { id: "ui-settings-general", name: "@deepseek-ai/dsh-client-ui-settings-general" },
        { id: "ui-conversation", name: "@deepseek-ai/dsh-client-ui-conversation" },
        { id: "credentials", name: "dshfast:worker-credentials" },
        { id: "attachments", name: "dshfast:worker-attachments" },
        { id: "directory-picker", name: "dshfast:worker-directory-picker" },
        { id: "session", name: "@deepseek-ai/dsh-session" },
        { id: "session-persistence-sqlite", name: "dshfast:worker-session-persistence-sqlite" },
        { id: "session-projection", name: "@deepseek-ai/dsh-session-projection" },
        {
          id: "session-projection-cache",
          name: "@deepseek-ai/dsh-session-projection-cache",
          config: { writeEveryEvents: 200, writeIntervalMs: 5000 },
        },
        { id: "session-stats", name: "@deepseek-ai/dsh-session-stats" },
        {
          id: "session-title",
          name: "@deepseek-ai/dsh-session-title",
          config: { fallbackMaxWords: 5, fallbackMaxBytes: 40, maxTitleBytes: 80 },
        },
        {
          id: "session-title-llm",
          name: "@deepseek-ai/dsh-session-title-first-prompt-llm",
          config: { targetWords: 5, targetCjkCharacters: 10, maxInputBytes: 4096, maxOutputTokens: 64, timeoutMs: 60000 },
        },
        { id: "session-query", name: "dshfast:worker-session-query" },
        { id: "workspace", name: "@deepseek-ai/dsh-workspace" },
        { id: "llm", name: "@deepseek-ai/dsh-llm" },
        { id: "llm-retry", name: "@deepseek-ai/dsh-llm-retry" },
        {
          id: "llm-deepseek",
          name: "@deepseek-ai/dsh-llm-deepseek",
          config: deepseekBaseUrl ? { baseURL: deepseekBaseUrl } : {},
        },
        { id: "llm-pi-ai", name: "@deepseek-ai/dsh-llm-pi-ai" },
        { id: "token-meter", name: "@deepseek-ai/dsh-token-meter" },
        {
          id: "tool-result-pruner",
          name: "@deepseek-ai/dsh-compaction-tool-result-pruner",
          config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 },
        },
        { id: "compaction-basic", name: "@deepseek-ai/dsh-compaction-basic" },
        { id: "tools", name: "@deepseek-ai/dsh-tools" },
        {
          id: "system-prompt",
          name: "@deepseek-ai/dsh-system-prompt",
          config: { persona: "You are a helpful AI assistant running on DeepSeek Harness." },
        },
        { id: "agent", name: "@deepseek-ai/dsh-agent" },
        {
          id: "agent-default-model",
          name: "@deepseek-ai/dsh-agent-default-model",
          config: { provider: "deepseek-official", model: "deepseek-v4-flash" },
        },
        { id: "agent-loop", name: "@deepseek-ai/dsh-agent-loop", config: { agents: [] } },
        { id: "jobs", name: "@deepseek-ai/dsh-jobs-local" },
        { id: "subagent", name: "@deepseek-ai/dsh-subagent" },
        { id: "skill", name: "@deepseek-ai/dsh-skill" },
        { id: "commands", name: "@deepseek-ai/dsh-commands" },
        { id: "command-compact", name: "@deepseek-ai/dsh-command-compact" },
        { id: "session-log-download", name: "@deepseek-ai/dsh-session-log-export" },
        { id: "command-feedback", name: "@deepseek-ai/dsh-command-feedback" },
        { id: "goal", name: "@deepseek-ai/dsh-goal" },
        { id: "goal-round-driver", name: "@deepseek-ai/dsh-goal-round-driver" },
        { id: "command-goal", name: "@deepseek-ai/dsh-command-goal" },
        { id: "tool-goal", name: "@deepseek-ai/dsh-tool-goal" },
        { id: "web", name: "@deepseek-ai/dsh-web", config: { searchProvider: "deepseek-official" } },
        {
          id: "web-search-deepseek",
          name: "@deepseek-ai/dsh-web-search-deepseek",
          config: { apiKeyEnv: "DEEPSEEK_API_KEY" },
        },
        { id: "message-feedback", name: "@deepseek-ai/dsh-message-feedback", config: { maxNoteBytes: 8192 } },
        {
          id: "plan-mode",
          name: "@deepseek-ai/dsh-plan-mode",
          config: { section: "You are in plan mode. Explore and submit your plan with exit_plan_mode." },
        },
        { id: "tool-todo", name: "@deepseek-ai/dsh-tool-todo", config: { allowParallelInProgress: true } },
        { id: "user-questions", name: "@deepseek-ai/dsh-user-questions" },
        { id: "shell-capability", name: "dshfast:worker-shell-capability" },
        { id: "approval", name: "@deepseek-ai/dsh-user-approval", config: { policy: "ask" } },
        {
          id: "permission",
          name: "@deepseek-ai/dsh-permission-presets",
          config: {
            presets: {
              "read-only": { sandbox: "read-only", approval: "ask" },
              "workspace-write": { sandbox: "workspace-write", approval: "ask" },
              "danger-full-access": { sandbox: "danger-full-access", approval: "never" },
            },
          },
        },
        { id: "cordis-host-runner", name: "@deepseek-ai/dsh-cordis-host-runner" },
        { id: "plugin-inventory", name: "@deepseek-ai/dsh-host-plugin-inventory" },
        {
          id: "api-gateway",
          name: "@deepseek-ai/dsh-host-apiproxy",
          config: { nativeOpen: false, coldBlankProbeMaxBytes: 0 },
        },
      ],
      modules: {
        "@deepseek-ai/cordis-plugin-timer": { load: () => TimerPlugin },
        "@deepseek-ai/dsh-typert-registry": { load: () => TypertRegistryPlugin },
        "dshfast:worker-typert-static": {
          load: () => ({
            name: "worker-typert-static",
            inject: ["typert"],
            apply(c: Context) {
              for (const manifest of [
                commandsTypert,
                goalTypert,
                cordisHostRunnerTypert,
                pluginInventoryTypert,
                messageFeedbackTypert,
              ]) {
                c.effect(() => c.typert.register(manifest as never), "worker-typert-static");
              }
            },
          }),
        },
        "dshfast:worker-connection-host": {
          load: () => ({
            name: "worker-connection-host",
            apply(c: Context) {
              c.plugin(HostConnectionService, []);
            },
          }),
        },
        "@deepseek-ai/dsh-api-gateway": { load: () => ApiGatewayPlugin },
        "@deepseek-ai/dsh-storage": { load: () => StoragePlugin },
        "dshfast:worker-storage-sqlite": {
          load: () => ({
            name: "worker-storage-sqlite",
            inject: ["storage"],
            apply(c: Context) {
              registerDoSqliteStorage(c, db);
            },
          }),
        },
        "@deepseek-ai/dsh-storage-domain": { load: () => StorageDomainPlugin },
        "dshfast:worker-settings": {
          load: () => ({
            name: "worker-settings",
            apply(c: Context) {
              c.plugin(DoSettingsProvider, db);
            },
          }),
        },
        "@deepseek-ai/dsh-client-locale": { load: () => ClientLocaleHostPlugin },
        "@deepseek-ai/dsh-client-ui-theme": { load: () => ClientUiThemeHostPlugin },
        "@deepseek-ai/dsh-client-ui-settings-general": { load: () => ClientUiSettingsGeneralHostPlugin },
        "@deepseek-ai/dsh-client-ui-conversation": { load: () => ClientUiConversationHostPlugin },
        "dshfast:worker-credentials": {
          load: () => ({
            name: "worker-credentials",
            apply(c: Context) {
              credentials = new DoCredentialProvider(c, db, initialEnv);
            },
          }),
        },
        "dshfast:worker-attachments": {
          load: () => ({
            name: "worker-attachments",
            apply(c: Context) {
              c.plugin(DoAttachmentStore, db);
            },
          }),
        },
        "dshfast:worker-directory-picker": {
          load: () => ({
            name: "worker-directory-picker",
            apply(c: Context) {
              c.plugin(WorkersDirectoryPicker);
            },
          }),
        },
        "@deepseek-ai/dsh-session": { load: () => SessionPlugin },
        "dshfast:worker-session-persistence-sqlite": {
          load: () => ({
            name: "worker-session-persistence-sqlite",
            inject: ["sessions"],
            apply(c: Context) {
              persistence = new SqliteSessionPersistence(c, { writeBatchMaxDelayMs: 5 }, db);
            },
          }),
        },
        "@deepseek-ai/dsh-session-projection": { load: () => SessionProjectionPlugin },
        "@deepseek-ai/dsh-session-projection-cache": { load: () => SessionProjectionCachePlugin },
        "@deepseek-ai/dsh-session-stats": { load: () => SessionStatsPlugin },
        "@deepseek-ai/dsh-session-title": { load: () => SessionTitlePlugin },
        "@deepseek-ai/dsh-session-title-first-prompt-llm": { load: () => SessionTitleFirstPromptLlmPlugin },
        "dshfast:worker-session-query": {
          load: () => ({
            name: "worker-session-query",
            inject: ["sessions"],
            apply(c: Context) {
              c.plugin(DisabledSearchSessionQuery);
            },
          }),
        },
        "@deepseek-ai/dsh-workspace": { load: () => WorkspacePlugin },
        "@deepseek-ai/dsh-llm": { load: () => LlmPlugin },
        "@deepseek-ai/dsh-llm-retry": { load: () => LlmRetryPlugin },
        "@deepseek-ai/dsh-llm-deepseek": { load: () => LlmDeepSeekPlugin },
        "@deepseek-ai/dsh-llm-pi-ai": { load: () => LlmPiAiPlugin },
        "@deepseek-ai/dsh-token-meter": { load: () => TokenMeterPlugin },
        "@deepseek-ai/dsh-compaction-tool-result-pruner": { load: () => CompactionToolResultPrunerPlugin },
        "@deepseek-ai/dsh-compaction-basic": { load: () => CompactionBasicPlugin },
        "@deepseek-ai/dsh-tools": { load: () => ToolsPlugin },
        "@deepseek-ai/dsh-system-prompt": { load: () => SystemPromptPlugin },
        "@deepseek-ai/dsh-agent": { load: () => AgentPlugin },
        "@deepseek-ai/dsh-agent-default-model": { load: () => AgentDefaultModelPlugin },
        "@deepseek-ai/dsh-agent-loop": { load: () => AgentLoopPlugin },
        "@deepseek-ai/dsh-jobs-local": { load: () => JobsLocalPlugin },
        "@deepseek-ai/dsh-subagent": { load: () => SubagentPlugin },
        "@deepseek-ai/dsh-skill": { load: () => SkillPlugin },
        "@deepseek-ai/dsh-commands": { load: () => CommandsPlugin },
        "@deepseek-ai/dsh-command-compact": { load: () => CommandCompactPlugin },
        "@deepseek-ai/dsh-session-log-export": { load: () => SessionLogExportPlugin },
        "@deepseek-ai/dsh-command-feedback": { load: () => CommandFeedbackPlugin },
        "@deepseek-ai/dsh-goal": { load: () => GoalPlugin },
        "@deepseek-ai/dsh-goal-round-driver": { load: () => GoalRoundDriverPlugin },
        "@deepseek-ai/dsh-command-goal": { load: () => CommandGoalPlugin },
        "@deepseek-ai/dsh-tool-goal": { load: () => ToolGoalPlugin },
        "@deepseek-ai/dsh-web": { load: () => WebPlugin },
        "@deepseek-ai/dsh-web-search-deepseek": { load: () => WebSearchDeepSeekPlugin },
        "@deepseek-ai/dsh-message-feedback": { load: () => MessageFeedbackPlugin },
        "@deepseek-ai/dsh-plan-mode": { load: () => PlanModePlugin },
        "@deepseek-ai/dsh-tool-todo": { load: () => ToolTodoPlugin },
        "@deepseek-ai/dsh-user-questions": { load: () => UserQuestionsPlugin },
        "dshfast:worker-shell-capability": {
          load: () => ({
            name: "worker-shell-capability",
            apply(c: Context) {
              c.provide("shell", {
                sandboxMode: "workspace-write",
                exec: async () => {
                  throw new Error("local shell execution is unavailable on Cloudflare Workers");
                },
              });
            },
          }),
        },
        "@deepseek-ai/dsh-user-approval": { load: () => UserApprovalPlugin },
        "@deepseek-ai/dsh-permission-presets": { load: () => PermissionPresetsPlugin },
        "@deepseek-ai/dsh-cordis-host-runner": { load: () => CordisHostRunnerPlugin },
        "@deepseek-ai/dsh-host-plugin-inventory": { load: () => PluginInventoryPlugin },
        "@deepseek-ai/dsh-host-apiproxy": { load: () => ApiProxyPlugin },
      },
    });

    await persistence.ready;

    const workspaceRegistry = cordis.get("workspaceRegistry");
    if (!workspaceRegistry) throw new Error("workspaceRegistry service not active");
    if (workspaceRegistry.list().length === 0) {
      await workspaceRegistry.create("/workspace");
    }

    const apiProxy = cordis.get("apiProxy");
    const connection = cordis.get("connection") as HostConnectionService | undefined;
    if (!apiProxy || !connection) throw new Error("apiProxy or connection service not active");
    const fallbackHandler = toFetchHandler(apiProxy);
    const sharedFetch = connection.createSharedFetchHandler("/api", {
      fetch: (req) => fallbackHandler.fetch(req),
    });

    return { ctx: cordis, credentials, apiProxy, sharedFetch };
  }

  override async fetch(request: Request): Promise<Response> {
    const runtime = await this.ready;
    runtime.credentials.updateEnv(this.env);

    const pathname = new URL(request.url).pathname;
    if (request.method === "GET" && pathname === MUX_EVENTS_PATH) {
      return acceptWebSocketDownlink(request, (signal) =>
        runtime.apiProxy.events.mux({ rpcId: RpcId(crypto.randomUUID()), payload: {} }, signal),
      );
    }
    if (request.method === "GET" && pathname === HOST_EVENTS_PATH) {
      return acceptWebSocketDownlink(request, (signal) =>
        runtime.apiProxy.events.host({ rpcId: RpcId(crypto.randomUUID()), payload: {} }, signal),
      );
    }

    return runtime.sharedFetch.fetch(request);
  }
}

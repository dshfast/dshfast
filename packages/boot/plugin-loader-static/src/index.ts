/**
 * Static Cordis plugin loader for Cloudflare Workers and Durable Objects.
 * Activates statically bundled plugins in dependency-waiting order and exposes
 * the `loader` inspection face consumed by `@deepseek-ai/dsh-host-plugin-inventory`.
 */
import { Context, Service, type Fiber, type FiberState } from "@deepseek-ai/cordis";

const FIBER_STATE_ACTIVE = 2 as FiberState.ACTIVE;

export interface StaticPluginEntry {
  readonly id: string;
  readonly name: string;
  readonly config?: unknown;
  readonly disabled?: boolean;
}

export interface StaticModuleResolver {
  load(): Promise<unknown> | unknown;
}

export interface StaticPluginLoaderConfig {
  readonly entries: readonly StaticPluginEntry[];
  readonly modules: Readonly<Record<string, StaticModuleResolver>>;
}

interface RuntimeRecord {
  options: StaticPluginEntry;
  fiber?: Fiber;
}

function unwrapExports(exports: unknown): unknown {
  if (exports === null || exports === undefined) return exports;
  const obj = exports as { default?: unknown; __esModule?: boolean };
  const unwrapped = obj.default ?? exports;
  if (unwrapped && (typeof unwrapped === "object" || typeof unwrapped === "function")) {
    const inner = unwrapped as { default?: unknown; __esModule?: boolean };
    if (inner.__esModule) return inner.default ?? unwrapped;
  }
  return unwrapped;
}

export class StaticPluginLoader extends Service {
  private readonly records: RuntimeRecord[];
  private readonly modules: Readonly<Record<string, StaticModuleResolver>>;

  constructor(ctx: Context, config: StaticPluginLoaderConfig) {
    super(ctx, "staticPluginLoader");
    this.records = config.entries.map((entry) => ({ options: { ...entry } }));
    this.modules = config.modules;

    // Expose the read-only Loader face consumed by @deepseek-ai/dsh-host-plugin-inventory.
    ctx.provide("loader", {
      entries: () =>
        this.records.map((record) => ({
          id: record.options.id,
          disabled: Boolean(record.options.disabled),
          fiber: record.fiber,
          options: {
            name: record.options.name,
            group: false,
          },
        })),
      await: () => this.await(),
    });
  }

  async start(): Promise<void> {
    const rootCtx = this.ctx.root;
    await Promise.all(
      this.records.map(async (record) => {
        if (record.options.disabled) return;
        const resolver = this.modules[record.options.name];
        if (!resolver) throw new Error(`static_plugin_not_bundled:${record.options.name}`);
        const plugin = unwrapExports(await resolver.load());
        const fiber = rootCtx.plugin(plugin as never, record.options.config as never);
        record.fiber = fiber;
        await fiber;
      }),
    );
    await this.await();
    for (const record of this.records) {
      if (record.options.disabled) continue;
      if (record.fiber?.state !== FIBER_STATE_ACTIVE) {
        const missing = Object.keys(record.fiber?.inject ?? {}).filter((k) => this.ctx.get(k) === undefined);
        throw new Error(`static_plugin_not_active:${record.options.name}:${missing.join(",")}`);
      }
    }
  }

  async await(): Promise<void> {
    do {
      await Promise.all(this.records.map(async (record) => { await record.fiber?.await(); }));
    } while (this.records.some((record) => record.fiber?.inertia !== undefined));
  }
}

export async function bootStaticPlugins(ctx: Context, config: StaticPluginLoaderConfig): Promise<StaticPluginLoader> {
  await ctx.plugin(StaticPluginLoader, config);
  const loader = ctx.get("staticPluginLoader") as StaticPluginLoader | undefined;
  if (!loader) throw new Error("static_plugin_loader_missing");
  await loader.start();
  return loader;
}

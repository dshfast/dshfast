#!/usr/bin/env node
/** Serve the built Worker with isolated local D1/R2/DOs. No deployed resources or model credentials. */
import { createRequire } from "node:module";
import { readFileSync, realpathSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { applyPluginSchema, pluginSchemas } from "./plugin-schemas.mjs";
import { buildContext, cliProductRoot } from "../../../scripts/build/product-paths.mjs";

export async function startLocalWorker({ port = 0, overrides = {}, forbidOutbound = false } = {}) {
  const context = buildContext(cliProductRoot());
  const app = context.appRoot;
  const require = createRequire(realpathSync(join(app, "node_modules/@cloudflare/vite-plugin/package.json")));
  const { Miniflare, convertV4MiniflareOptions } = require("miniflare");
  const output = join(app, ".cloudflare/output/v0/workers/default");
  const config = JSON.parse(readFileSync(join(output, "worker.config.json"), "utf8"));

  const bindings = Object.fromEntries(Object.entries(config.env).filter(([, row]) => row.type === "text").map(([key, row]) => [key, row.value]));
  Object.assign(bindings, {
    AUTH_BASE_URL: `http://127.0.0.1:${port}`, AUTH_SECRET: randomBytes(32).toString("hex"),
    CREDENTIALS_KEY: randomBytes(32).toString("base64"), SITE_ENVIRONMENT_LABEL: "Local acceptance",
    AUTH_SIGNUP_ENABLED: "false",
    // Local acceptance never inherits real deployment administrators.
    SITE_ADMIN_USER_IDS: process.env.DSH_LOCAL_SITE_ADMIN_USER_IDS ?? "[]",
    PLATFORM_AI_ENABLED: process.env.DSH_LOCAL_PLATFORM_AI === "1" ? "true" : "false",
    ...(process.env.DSH_LOCAL_PLATFORM_AI === "1" ? { AI_GATEWAY_ID: "local-fixture-gateway" } : {}),
    AUTH_REGISTRATION_TOKEN: process.env.DSH_LOCAL_REGISTRATION_TOKEN ?? randomBytes(32).toString("base64url"),
  });
  const directory = mkdtempSync(join(tmpdir(), "dshfast-local-"));
  const options = () => convertV4MiniflareOptions({
    host: "127.0.0.1", port, modulesRoot: join(output, "bundle"),
    modules: ["index.js", ...readdirSync(join(output, "bundle"), { recursive: true }).filter(file => file.endsWith(".js") && file !== "index.js")].map(file => ({ type: "ESModule", path: join(output, "bundle", file) })),
    compatibilityDate: process.env.DSH_LOCAL_COMPATIBILITY_DATE ?? config.compatibilityDate,
    compatibilityFlags: config.compatibilityFlags, bindings,
    ...(forbidOutbound ? {
      outboundService: async request => {
        console.error(`LOCAL_OUTBOUND_REQUEST ${new URL(request.url).origin}`);
        return new Response("Outbound network is forbidden in local UI acceptance", { status: 503 });
      },
    } : {}),
    durableObjects: Object.fromEntries(Object.entries(config.env).filter(([, row]) => row.type === "durable-object").map(([name, row]) => [name, { className: row.exportName, useSQLite: true }])),
    durableObjectsPersist: join(directory, "do"), d1Databases: ["AUTH_DB"], d1Persist: join(directory, "d1"),
    r2Buckets: ["FILES"], r2Persist: join(directory, "r2"),
    kvNamespaces: ["CACHE"], kvPersist: join(directory, "kv"),
    assets: { directory: join(output, "assets"), binding: "ASSETS", run_worker_first: true, routerConfig: { has_user_worker: true },
      assetConfig: { not_found_handling: "single-page-application" } },
  });
  const stop = async () => { try { await mf.dispose(); } finally { rmSync(directory, { recursive: true, force: true }); } };
  Object.assign(bindings, overrides);
  const mf = new Miniflare(options());
  try {
    await mf.ready;
    const db = await mf.getD1Database("AUTH_DB");
    const schemas = [
      ...readdirSync(join(context.baseRoot, "apps/web/migrations")).filter(file => file.endsWith(".sql")).sort().map(file => join(context.baseRoot, "apps/web/migrations", file)),
    ];
    for (const file of schemas) {
      const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "");
      for (const statement of sql.split(";").filter(statement => statement.trim())) await db.prepare(statement).run();
    }
    for (const schema of pluginSchemas(context.productRoot)) await applyPluginSchema(schema, async sql => (await db.prepare(sql).all()).results);
    return { mf, config, stop, setBindings: async values => {
      Object.assign(bindings, values);
      await mf.setOptions(options());
      await mf.ready;
    } };
  } catch (error) { await stop(); throw error; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.DSH_LOCAL_PORT ?? 5179);
  const { config, stop } = await startLocalWorker({ port, forbidOutbound: process.env.DSH_LOCAL_FORBID_OUTBOUND === "1" });
  console.log(`Local Worker ready: http://127.0.0.1:${port}; compatibility ${process.env.DSH_LOCAL_COMPATIBILITY_DATE ?? config.compatibilityDate}`);
  console.log("Isolated local storage; AI provider unavailable. Use deployed acceptance separately for model execution.");
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, async () => { await stop(); process.exit(0); });
}

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const clientDist = path.join(repoRoot, "apps/web/dist/client");
const workerScript = path.join(repoRoot, "apps/web/dist/worker/index.js");
const defaultPersistDir = path.join(repoRoot, ".wrangler/state/do-sqlite");
const devVarsPath = path.join(repoRoot, ".dev.vars");

const MIME_BY_EXT = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

function parsePortArg(argv) {
  const idx = argv.indexOf("--port");
  if (idx >= 0 && argv[idx + 1]) return Number(argv[idx + 1]);
  return Number(process.env.PORT || 8788);
}

function loadDevVars(filePath = devVarsPath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key.length > 0 && value.length > 0) out[key] = value;
  }
  return out;
}

export function createStaticAssetFetcher(distRoot = clientDist) {
  return async (request) => {
    const url = new URL(request.url);
    const decoded = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const candidate = path.resolve(distRoot, `.${decoded}`);
    if (!candidate.startsWith(distRoot)) {
      return new Response("forbidden", { status: 403 });
    }
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
      return new Response("not found", { status: 404 });
    }
    const ext = path.extname(candidate).toLowerCase();
    const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";
    return new Response(fs.readFileSync(candidate), {
      status: 200,
      headers: { "content-type": contentType },
    });
  };
}

export async function startLocalWorker({
  port = 0,
  persistDir,
  deepseekBaseUrl,
  deepseekApiKey,
  deepseekSearchBaseUrl,
  trustedHosts,
} = {}) {
  const bindings = {};
  if (typeof deepseekApiKey === "string" && deepseekApiKey.length > 0) {
    bindings.DEEPSEEK_API_KEY = deepseekApiKey;
  }
  if (typeof deepseekBaseUrl === "string" && deepseekBaseUrl.length > 0) {
    bindings.DEEPSEEK_BASE_URL = deepseekBaseUrl;
  }
  if (typeof deepseekSearchBaseUrl === "string" && deepseekSearchBaseUrl.length > 0) {
    bindings.DEEPSEEK_SEARCH_BASE_URL = deepseekSearchBaseUrl;
  }
  if (typeof trustedHosts === "string" && trustedHosts.length > 0) {
    bindings.TRUSTED_HOSTS = trustedHosts;
  }

  const mf = new Miniflare({
    host: "127.0.0.1",
    port,
    modules: [{ type: "ESModule", path: workerScript }],
    compatibilityDate: "2026-08-01",
    compatibilityFlags: ["nodejs_compat"],
    durableObjects: {
      SESSION_HOST: {
        className: "SessionHostObject",
        useSQLite: true,
      },
    },
    ...(persistDir ? { durableObjectsPersist: persistDir } : {}),
    bindings,
    serviceBindings: {
      ASSETS: createStaticAssetFetcher(clientDist),
    },
  });
  const url = await mf.ready;
  return { mf, url };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const port = parsePortArg(argv);
  const ephemeral = argv.includes("--ephemeral");
  const devVars = loadDevVars();
  const persistDir = ephemeral ? undefined : defaultPersistDir;
  if (persistDir) fs.mkdirSync(persistDir, { recursive: true });

  const { mf, url } = await startLocalWorker({
    port,
    persistDir,
    deepseekApiKey: process.env.DEEPSEEK_API_KEY || devVars.DEEPSEEK_API_KEY,
    deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL || devVars.DEEPSEEK_BASE_URL,
    deepseekSearchBaseUrl: process.env.DEEPSEEK_SEARCH_BASE_URL || devVars.DEEPSEEK_SEARCH_BASE_URL,
    trustedHosts: process.env.TRUSTED_HOSTS || devVars.TRUSTED_HOSTS,
  });

  console.log(`dshfast local Cloudflare Worker ready at ${url.origin}`);
  const shutdown = async () => {
    await mf.dispose();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

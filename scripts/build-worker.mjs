import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import ts from "typescript";
import { discoverClientRoster } from "./composition/client-roster.mjs";
import { createDshSourceResolver } from "./composition/resolve-dsh.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const dshRoot = path.join(repoRoot, ".submodules/deepseek-harness");
const outFile = path.join(repoRoot, "apps/web/dist/worker/index.js");

const resolveDsh = createDshSourceResolver(repoRoot, { target: "worker" });
const { bootGraph } = discoverClientRoster(dshRoot);

const vfsPath = path.join(
  repoRoot,
  "packages/cloudflare-worker/dshfast-cloudflare-worker-session-host/src/vfs.ts",
);
const vfsPromisesPath = path.join(
  repoRoot,
  "packages/cloudflare-worker/dshfast-cloudflare-worker-session-host/src/vfs-promises.ts",
);

const attributionPath = path.join(dshRoot, "packages/llm/llm/src/attribution.ts");
const apiGatewayPath = path.join(dshRoot, "packages/api/gateway/src/index.ts");
const apiProxyIndexPath = path.join(dshRoot, "packages/host/apiproxy/src/index.ts");
const llmPkgVersion = JSON.parse(
  fs.readFileSync(path.join(dshRoot, "packages/llm/llm/package.json"), "utf8"),
).version;

function workerCompositionPlugin() {
  return {
    name: "dshfast-worker-composition",
    setup(build) {
      build.onResolve({ filter: /^virtual:dsh-worker-boot-graph$/ }, () => ({
        path: "virtual:dsh-worker-boot-graph",
        namespace: "dshfast-virtual",
      }));

      build.onLoad({ filter: /^virtual:dsh-worker-boot-graph$/, namespace: "dshfast-virtual" }, () => ({
        contents: `export const bootGraph = ${JSON.stringify(bootGraph)};`,
        loader: "js",
      }));

      build.onResolve({ filter: /^node:fs$/ }, () => ({ path: vfsPath }));
      build.onResolve({ filter: /^node:fs\/promises$/ }, () => ({ path: vfsPromisesPath }));

      build.onResolve({ filter: /^node:os$/ }, () => ({
        path: "node:os",
        namespace: "dshfast-node-shim",
      }));
      build.onLoad({ filter: /^node:os$/, namespace: "dshfast-node-shim" }, () => ({
        contents: [
          `export const homedir = () => "/home/dsh";`,
          `export const tmpdir = () => "/tmp";`,
          `export const platform = () => "linux";`,
          `export const release = () => "0.0.0";`,
          `export const arch = () => "x64";`,
          `export const EOL = "\\n";`,
          `export const networkInterfaces = () => ({});`,
          `export default { homedir, tmpdir, platform, release, arch, EOL, networkInterfaces };`,
        ].join("\n"),
        loader: "js",
      }));

      build.onResolve({ filter: /^node:child_process$/ }, () => ({
        path: "node:child_process",
        namespace: "dshfast-node-shim",
      }));
      build.onLoad({ filter: /^node:child_process$/, namespace: "dshfast-node-shim" }, () => ({
        contents: [
          `export function spawn() { throw new Error("node:child_process is unavailable on Cloudflare Workers"); }`,
          `export function execFile() { throw new Error("node:child_process is unavailable on Cloudflare Workers"); }`,
          `export default { spawn, execFile };`,
        ].join("\n"),
        loader: "js",
      }));

      build.onResolve({ filter: /^node:module$/ }, () => ({
        path: "node:module",
        namespace: "dshfast-node-shim",
      }));
      build.onLoad({ filter: /^node:module$/, namespace: "dshfast-node-shim" }, () => ({
        contents: `export function createRequire() { throw new Error("node:module is unavailable on Cloudflare Workers"); }`,
        loader: "js",
      }));

      build.onResolve({ filter: /^node:vm$/ }, () => ({
        path: "node:vm",
        namespace: "dshfast-node-shim",
      }));
      build.onLoad({ filter: /^node:vm$/, namespace: "dshfast-node-shim" }, () => ({
        contents: [
          `export function createContext() { throw new Error("node:vm is unavailable on Cloudflare Workers"); }`,
          `export function runInContext() { throw new Error("node:vm is unavailable on Cloudflare Workers"); }`,
          `export class Script { constructor() { throw new Error("node:vm is unavailable on Cloudflare Workers"); } }`,
          `export default { createContext, runInContext, Script };`,
        ].join("\n"),
        loader: "js",
      }));

      build.onResolve({ filter: /^@(deepseek-ai|dshfast)\// }, (args) => {
        const resolved = resolveDsh(args.path);
        if (resolved) return { path: resolved };
        return null;
      });

      build.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
        let source = fs.readFileSync(args.path, "utf8");
        let mutated = false;
        if (args.path === attributionPath) {
          source = source
            .replace(/import\s+\{\s*createRequire\s*\}\s+from\s+['"]node:module['"]\s*;?/u, "")
            .replace(
              /createRequire\(import\.meta\.url\)\(['"]\.\.\/package\.json['"]\)/u,
              `(${JSON.stringify({ version: llmPkgVersion })})`,
            );
          mutated = true;
        }
        if (args.path === apiGatewayPath) {
          source = source
            .replace(
              "const NEVER_ABORTED_SIGNAL = new AbortController().signal",
              "let NEVER_ABORTED_SIGNAL: AbortSignal | undefined",
            )
            .replace(
              "request.signal ?? NEVER_ABORTED_SIGNAL",
              "request.signal ?? (NEVER_ABORTED_SIGNAL ??= new AbortController().signal)",
            );
          mutated = true;
        }
        if (args.path === apiProxyIndexPath) {
          source = source.replace("cwd: process.cwd(),", 'cwd: "/workspace",');
          mutated = true;
        }
        if (source.includes("@Remote")) {
          const transpiled = ts.transpileModule(source, {
            fileName: args.path,
            compilerOptions: {
              target: ts.ScriptTarget.ES2022,
              module: ts.ModuleKind.ESNext,
              experimentalDecorators: false,
              useDefineForClassFields: true,
              verbatimModuleSyntax: true,
            },
          });
          return {
            contents: transpiled.outputText,
            loader: "js",
            resolveDir: path.dirname(args.path),
          };
        }
        if (mutated) {
          return {
            contents: source,
            loader: "ts",
            resolveDir: path.dirname(args.path),
          };
        }
        return null;
      });
    },
  };
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });

await esbuild.build({
  entryPoints: [path.join(repoRoot, "apps/web/src/server.ts")],
  outfile: outFile,
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  mainFields: ["module", "main"],
  conditions: ["workerd", "worker", "import"],
  nodePaths: [
    path.join(repoRoot, "node_modules"),
    path.join(repoRoot, "apps/web/node_modules"),
  ],
  external: [
    "cloudflare:workers",
    "node:async_hooks",
    "node:buffer",
    "node:crypto",
    "node:diagnostics_channel",
    "node:events",
    "node:path",
    "node:path/posix",
    "node:stream",
    "node:string_decoder",
    "node:timers",
    "node:url",
    "node:util",
    "node:util/types",
  ],
  define: {
    "process.versions.node": '"0.0.0"',
    "process.execArgv": "[]",
    "process.env.CORDIS_SHARED": "undefined",
    "process.platform": '"linux"',
  },
  plugins: [workerCompositionPlugin()],
});

const builtCode = fs.readFileSync(outFile, "utf8");
for (const forbidden of ["node:sqlite", "node:http", "node:https", "node:net"]) {
  if (builtCode.includes(`"${forbidden}"`) || builtCode.includes(`'${forbidden}'`)) {
    throw new Error(`worker bundle purity check failed: forbidden import "${forbidden}" found in ${outFile}`);
  }
}

console.log(`worker bundle ok: ${path.relative(repoRoot, outFile)} (${(builtCode.length / 1024).toFixed(1)} KiB)`);

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import ts from "typescript";
import { defineConfig, type Plugin } from "vite";
import { discoverClientRoster } from "../../scripts/composition/client-roster.mjs";
import { createDshSourceResolver } from "../../scripts/composition/resolve-dsh.mjs";

const webDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(webDir, "../..");
const dshRoot = path.join(repoRoot, ".submodules/deepseek-harness");
const webResolveAnchor = path.join(webDir, "src/client/main.tsx");
const webRequire = createRequire(path.join(webDir, "package.json"));
const katexDir = path.dirname(webRequire.resolve("katex/package.json"));
const resolveBrowserWorkspace = createDshSourceResolver(repoRoot, { target: "browser" });

const VIRTUAL_ID = "virtual:dsh-client-composition";
const RESOLVED_VIRTUAL_ID = "\0virtual:dsh-client-composition";

const VENDOR_PACKAGES: ReadonlySet<string> = new Set([
  "katex",
  "shiki",
  "mdast-util-from-markdown",
  "mdast-util-gfm",
  "mdast-util-math",
  "micromark-core-commonmark",
  "micromark-extension-gfm",
  "micromark-extension-math",
  "micromark-factory-space",
  "micromark-util-character",
  "micromark-util-classify-character",
  "micromark-util-sanitize-uri",
  "micromark-util-symbol",
  "micromark-util-types",
]);

const BOOT_GRAMMAR_FILES: readonly string[] = [
  "dist/typescript.mjs",
  "dist/shellscript.mjs",
  "dist/json.mjs",
];

const FONT_EXTENSIONS: readonly string[] = [".woff2", ".woff", ".ttf"];

function npmPackageOf(id: string): string | undefined {
  const parts = id.split("/node_modules/");
  if (parts.length === 1) return undefined;
  const [first, second] = parts[parts.length - 1].split("/");
  if (first.startsWith(".")) return undefined;
  if (first.startsWith("@")) return second === undefined ? undefined : `${first}/${second}`;
  return first;
}

function dshClientCompositionPlugin(): Plugin {
  const { bootGraph, clientEntries } = discoverClientRoster(dshRoot);

  return {
    name: "dshfast-client-composition",
    enforce: "pre",
    async resolveId(id, importer, options) {
      if (id === VIRTUAL_ID) return RESOLVED_VIRTUAL_ID;
      if (id === "node:module") {
        return path.join(webDir, "src/client/node-module-stub.ts");
      }

      const cleanId = id.split("?", 1)[0];
      const workspaceTarget = resolveBrowserWorkspace(cleanId);
      if (workspaceTarget) {
        const suffix = id.slice(cleanId.length);
        return `${workspaceTarget}${suffix}`;
      }

      // Upstream sources under `.submodules/deepseek-harness` have no local `node_modules`;
      // anchor bare third-party npm resolutions in `apps/web` so pnpm strict isolation finds them.
      if (
        importer &&
        importer.startsWith(dshRoot) &&
        !id.startsWith(".") &&
        !id.startsWith("/") &&
        !id.startsWith("\0") &&
        !id.startsWith("virtual:")
      ) {
        return this.resolve(id, webResolveAnchor, { ...options, skipSelf: true });
      }
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_ID) return null;
      const loaderEntries = clientEntries
        .filter((row) => row.id !== "@deepseek-ai/dsh-client-modules")
        .map((row) => `  ${JSON.stringify(row.id)}: () => import(${JSON.stringify(row.sourcePath)}),`)
        .join("\n");
      return [
        `export const bootGraph = ${JSON.stringify(bootGraph, null, 2)};`,
        `export const clientLoaders = {`,
        loaderEntries,
        `};`,
      ].join("\n");
    },
    transform(code, id) {
      const cleanId = id.split("?", 1)[0];
      if (!cleanId.endsWith(".ts") && !cleanId.endsWith(".tsx")) return null;
      if (!code.includes("@Remote")) return null;
      const out = ts.transpileModule(code, {
        fileName: cleanId,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          jsx: cleanId.endsWith(".tsx") ? ts.JsxEmit.Preserve : ts.JsxEmit.None,
          experimentalDecorators: false,
          useDefineForClassFields: true,
          verbatimModuleSyntax: true,
          sourceMap: true,
        },
      });
      return { code: out.outputText, map: out.sourceMapText ? JSON.parse(out.sourceMapText) : null };
    },
  };
}

export default defineConfig({
  plugins: [dshClientCompositionPlugin(), react()],
  resolve: {
    alias: [
      { find: /^node:module$/u, replacement: path.join(webDir, "src/client/node-module-stub.ts") },
      { find: /^katex\//u, replacement: `${katexDir}/` },
      {
        find: /^@(deepseek-ai|dshfast)\/.+$/u,
        replacement: "$&",
        customResolver(id) {
          const cleanId = id.split("?", 1)[0];
          const resolved = resolveBrowserWorkspace(cleanId);
          if (!resolved) return null;
          return `${resolved}${id.slice(cleanId.length)}`;
        },
      },
    ],
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        chunkFileNames(chunk): string {
          if (chunk.name === "index" || chunk.name === "vendor") return "assets/[name]-[hash].js";
          const isLangChunk = chunk.moduleIds.some((id) => id.includes("/node_modules/@shikijs/langs/"));
          return isLangChunk ? "assets/langs/[name]-[hash].js" : "assets/[name]-[hash].js";
        },
        assetFileNames(asset): string {
          const fileName = asset.names?.[0] ?? "";
          const isFont = FONT_EXTENSIONS.some((ext) => fileName.endsWith(ext));
          return isFont ? "assets/fonts/[name]-[hash][extname]" : "assets/[name]-[hash][extname]";
        },
        manualChunks(id: string): string | undefined {
          const pkg = npmPackageOf(id);
          if (pkg === undefined) return undefined;
          if (pkg === "@shikijs/langs") {
            return BOOT_GRAMMAR_FILES.some((file) => id.endsWith(`/${file}`)) ? "vendor" : undefined;
          }
          return VENDOR_PACKAGES.has(pkg) ? "vendor" : undefined;
        },
      },
    },
  },
  server: {
    fs: {
      allow: [repoRoot],
    },
  },
  define: {
    "process.versions.node": '"0.0.0"',
    "process.execArgv": "[]",
    "process.env.CORDIS_SHARED": "undefined",
  },
});

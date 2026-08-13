/**
 * Strict TypeScript verification over 100% of DshFast-owned source files
 * against compiler-emitted `.d.ts` declarations of the pinned upstream
 * `.submodules/deepseek-harness` sources (keeping the submodule untouched).
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDshSourceResolver } from "../composition/resolve-dsh.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const dshRoot = path.join(repoRoot, ".submodules/deepseek-harness");
const outRoot = path.join(repoRoot, ".artifacts/typecheck");
const declRoot = path.join(outRoot, "dsh-declarations");

const require = createRequire(path.join(repoRoot, "package.json"));
const ts = require("typescript");

fs.mkdirSync(declRoot, { recursive: true });

// 1. Discover every `@deepseek-ai/*` package source path so inter-package imports resolve cleanly
const hostCfgRead = ts.readConfigFile(path.join(dshRoot, "tsconfig.host.json"), ts.sys.readFile);
const hostCfgParsed = ts.parseJsonConfigFileContent(hostCfgRead.config, ts.sys, dshRoot);
const clientCfgRead = ts.readConfigFile(path.join(dshRoot, "tsconfig.client.json"), ts.sys.readFile);
const clientCfgParsed = ts.parseJsonConfigFileContent(clientCfgRead.config, ts.sys, dshRoot);

const upstreamSourcePaths = {};
for (const srcPaths of [clientCfgParsed.options.paths || {}, hostCfgParsed.options.paths || {}]) {
  for (const [key, targets] of Object.entries(srcPaths)) {
    upstreamSourcePaths[key] = targets.map((t) => path.resolve(dshRoot, t));
  }
}

const baseTsconfig = JSON.parse(fs.readFileSync(path.join(repoRoot, "tsconfig.json"), "utf8"));
for (const [key, targets] of Object.entries(baseTsconfig.compilerOptions.paths || {})) {
  upstreamSourcePaths[key] = targets.map((t) => path.resolve(repoRoot, t));
}

// 2. Build initial program over owned files to collect reachable `.submodules/deepseek-harness` `.ts`/`.tsx` files
const seedConfig = {
  ...baseTsconfig,
  compilerOptions: {
    ...baseTsconfig.compilerOptions,
    paths: upstreamSourcePaths,
    typeRoots: [
      path.join(repoRoot, "node_modules/@types"),
      path.join(repoRoot, "apps/web/node_modules/@types"),
    ],
  },
};
const parsedSeed = ts.parseJsonConfigFileContent(seedConfig, ts.sys, repoRoot);
const seedProgram = ts.createProgram({
  rootNames: parsedSeed.fileNames,
  options: parsedSeed.options,
});

const reachableUpstreamSources = seedProgram
  .getSourceFiles()
  .map((sf) => sf.fileName)
  .filter((fileName) => fileName.startsWith(`${dshRoot}/`) && !fileName.endsWith(".d.ts"));

// 3. Emit `.d.ts` declarations for reachable upstream source files with `noCheck: true` into `.artifacts/typecheck/dsh-declarations`
if (reachableUpstreamSources.length > 0) {
  const declProgram = ts.createProgram({
    rootNames: reachableUpstreamSources,
    options: {
      ...parsedSeed.options,
      rootDir: dshRoot,
      outDir: declRoot,
      noEmit: false,
      declaration: true,
      declarationMap: false,
      emitDeclarationOnly: true,
      noCheck: true,
      allowImportingTsExtensions: false,
    },
  });
  const emitResult = declProgram.emit(undefined, (fileName, text) => {
    // Rewrite `.ts` / `.tsx` relative specifier suffixes inside emitted `.d.ts` files to `.d.ts`
    const normalized = text.replace(
      /(from\s+['"]\.\.?\/[^'"]+?)\.(tsx|mts|ts)(['"])/gu,
      "$1.d.ts$3",
    );
    fs.mkdirSync(path.dirname(fileName), { recursive: true });
    fs.writeFileSync(fileName, normalized);
  });
  if (emitResult.emitSkipped) {
    throw new Error("typecheck: failed to emit upstream declaration surface");
  }
}

function toDeclarationTarget(absTarget) {
  if (absTarget.startsWith(`${dshRoot}/`) && !absTarget.endsWith(".d.ts") && !absTarget.endsWith(".json")) {
    const rel = path.relative(dshRoot, absTarget).replace(/\.(tsx|mts|ts)$/u, ".d.ts");
    const candidate = path.join(declRoot, rel);
    if (fs.existsSync(candidate)) return candidate;
  }
  return absTarget;
}

const declarationPaths = {};
for (const [key, targets] of Object.entries(upstreamSourcePaths)) {
  declarationPaths[key] = targets.map(toDeclarationTarget);
}

// Ensure `@deepseek-ai/dsh-client-web` resolves its `AppWebEntry` export from `boot.d.ts` as well
const resolveBrowser = createDshSourceResolver(repoRoot, { target: "browser" });
const clientWebBoot = resolveBrowser("@deepseek-ai/dsh-client-web");
if (clientWebBoot) {
  const bootDts = toDeclarationTarget(clientWebBoot);
  if (fs.existsSync(bootDts)) {
    declarationPaths["@deepseek-ai/dsh-client-web"] = [bootDts];
  }
}

// 4. Run strict TypeScript checking over 100% of owned source files
const ownedConfig = {
  compilerOptions: {
    ...baseTsconfig.compilerOptions,
    paths: declarationPaths,
    typeRoots: [
      path.join(repoRoot, "node_modules/@types"),
      path.join(repoRoot, "apps/web/node_modules/@types"),
    ],
  },
  include: baseTsconfig.include.map((pattern) => path.join(repoRoot, pattern)),
};

const ownedParsed = ts.parseJsonConfigFileContent(ownedConfig, ts.sys, repoRoot);
const ownedProgram = ts.createProgram({
  rootNames: ownedParsed.fileNames,
  options: ownedParsed.options,
});

const diagnostics = ts.getPreEmitDiagnostics(ownedProgram);
if (diagnostics.length > 0) {
  const formatted = ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: (f) => f,
    getCurrentDirectory: () => repoRoot,
    getNewLine: () => "\n",
  });
  console.error(formatted);
  process.exit(1);
}

console.log(
  `typecheck: strict check passed (${ownedParsed.fileNames.length} owned files against ${reachableUpstreamSources.length} pinned upstream declarations)`,
);

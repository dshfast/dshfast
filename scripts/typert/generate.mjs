/**
 * Generate Typert Host (`./typert`) and Client (`./remote`) contract artifacts
 * into `.artifacts/typert/` using the pinned official Typert generator without
 * writing anything into `.submodules/deepseek-harness`.
 */
import { build } from "esbuild";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sourceRoot = join(repoRoot, ".submodules/deepseek-harness");
const artifactsDir = join(repoRoot, ".artifacts/typert");
mkdirSync(artifactsDir, { recursive: true });

// Build a clean map of @deepseek-ai/* package names -> { dir, manifest } in the pinned submodule
const packageDirs = new Map();
const packageManifests = new Map();
function scanGroup(parentDir) {
  for (const name of readdirSync(parentDir)) {
    const dir = join(parentDir, name);
    if (!statSync(dir).isDirectory()) continue;
    const pkgJson = join(dir, "package.json");
    try {
      const pkg = JSON.parse(readFileSync(pkgJson, "utf8"));
      if (pkg.name) {
        packageDirs.set(pkg.name, dir);
        packageManifests.set(pkg.name, pkg);
      }
    } catch {}
  }
}
scanGroup(join(sourceRoot, "vendor"));
for (const cat of readdirSync(join(sourceRoot, "packages"))) {
  const catDir = join(sourceRoot, "packages", cat);
  if (statSync(catDir).isDirectory()) scanGroup(catDir);
}

// Bundle @deepseek-ai/dsh-typert-generator once into .artifacts/typert/generator.mjs
const generatorBundlePath = join(artifactsDir, "generator-bundle.mjs");
await build({
  entryPoints: [join(sourceRoot, "packages/typert/generator/src/index.ts")],
  outfile: generatorBundlePath,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  external: ["typescript", "@jridgewell/gen-mapping", "zod"],
  plugins: [
    {
      name: "dsh-submodule-source",
      setup(b) {
        b.onResolve({ filter: /^@deepseek-ai\// }, (args) => {
          const parts = args.path.split("/");
          const pkgName = `${parts[0]}/${parts[1]}`;
          const subpath = parts.slice(2).join("/");
          const dir = packageDirs.get(pkgName);
          if (!dir) return null;
          if (!subpath) return { path: join(dir, "src/index.ts") };
          return { path: join(dir, "src", `${subpath}.ts`) };
        });
      },
    },
  ],
});

const { WorkspaceAnalyzer, FaceModelEmitter } = await import(pathToFileURL(generatorBundlePath).href);
const require = createRequire(join(repoRoot, "package.json"));
const ts = require("typescript");

const read = ts.readConfigFile(join(sourceRoot, "tsconfig.host.json"), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, sourceRoot);
const paths = {};
for (const [name, values] of Object.entries(parsed.options.paths || {})) {
  paths[name] = values.map((v) => join(sourceRoot, v));
}

// Restrict project references to the @Remote contributor closure so CLI-only SDK
// packages (such as e2b / claude-agent-sdk) are never loaded into FaceAnalyzer.
const remoteContributors = [];
const closureDirs = new Set();
const visitQueue = [];
for (const [pkgName, pkg] of packageManifests) {
  if (pkg.exports?.["./remote"] !== undefined) {
    remoteContributors.push(pkgName);
    visitQueue.push(pkgName);
  }
}
const visitedPkgs = new Set();
while (visitQueue.length > 0) {
  const current = visitQueue.shift();
  if (visitedPkgs.has(current)) continue;
  visitedPkgs.add(current);
  const dir = packageDirs.get(current);
  if (dir) closureDirs.add(resolve(dir));
  const manifest = packageManifests.get(current);
  for (const dep of Object.keys({ ...manifest?.dependencies, ...manifest?.peerDependencies })) {
    if (packageDirs.has(dep) && !visitedPkgs.has(dep)) {
      visitQueue.push(dep);
    }
  }
}

const filteredReferences = (parsed.projectReferences || [])
  .filter((ref) => {
    const refDir = ref.path.endsWith(".json") ? dirname(ref.path) : ref.path;
    return closureDirs.has(resolve(refDir));
  })
  .map((ref) => ({ path: ref.path }));

const hostConfigPath = join(artifactsDir, "typert-host.tsconfig.json");
writeFileSync(
  hostConfigPath,
  JSON.stringify(
    {
      extends: join(sourceRoot, "tsconfig.host.json"),
      compilerOptions: {
        paths,
        typeRoots: [join(repoRoot, "node_modules/@types")],
        types: ["node"],
      },
      files: [],
      include: [],
      references: filteredReferences,
    },
    null,
    2,
  ),
);

const options = {
  root: sourceRoot,
  hostConfig: hostConfigPath,
  faces: ["host"],
  checkDiagnostics: false,
  rejectBuildOutputs: true,
  mode: "check",
};

const workspace = new WorkspaceAnalyzer({ ...options, packages: remoteContributors }).analyze();
let emittedCount = 0;

for (const face of workspace.faces) {
  const emitter = new FaceModelEmitter(face);
  for (const pkg of face.packages) {
    const shortName = pkg.name.replace("@deepseek-ai/", "");
    const artifact = emitter.emit(pkg.name);
    if (artifact.remote) {
      const remoteDir = join(artifactsDir, "remote", shortName);
      mkdirSync(remoteDir, { recursive: true });
      writeFileSync(join(remoteDir, "remote.d.ts"), artifact.remote.dts.replace(/\/\/# sourceMappingURL=.*$/m, ""));
      writeFileSync(join(remoteDir, "remote.js"), artifact.remote.js);
    }
    if (artifact.js && artifact.dts) {
      const hostDir = join(artifactsDir, "host", shortName);
      mkdirSync(hostDir, { recursive: true });
      writeFileSync(join(hostDir, "typert.d.ts"), artifact.dts.replace(/\/\/# sourceMappingURL=.*$/m, ""));
      writeFileSync(join(hostDir, "typert.js"), artifact.js);
    }
    emittedCount++;
  }
}

console.log(`typert: generated ${emittedCount} official Host/Client Remote contract pair(s) in .artifacts/typert`);

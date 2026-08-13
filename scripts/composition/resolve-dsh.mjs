import fs from "node:fs";
import path from "node:path";

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs"];

function walkPackageManifests(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === ".git" || ent.name === "lib" || ent.name === "dist") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkPackageManifests(full, out);
    } else if (ent.name === "package.json") {
      out.push(full);
    }
  }
  return out;
}

function trySourceFile(basePath) {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) return basePath;
  for (const ext of SOURCE_EXTENSIONS) {
    if (fs.existsSync(basePath + ext) && fs.statSync(basePath + ext).isFile()) return basePath + ext;
  }
  for (const ext of SOURCE_EXTENSIONS) {
    const idx = path.join(basePath, `index${ext}`);
    if (fs.existsSync(idx) && fs.statSync(idx).isFile()) return idx;
  }
  return undefined;
}

function libPathToSourceCandidate(pkgDir, exportTarget) {
  if (typeof exportTarget !== "string") return undefined;
  const normalized = exportTarget.replace(/^\.\//u, "");
  if (normalized.startsWith("src/")) {
    return trySourceFile(path.join(pkgDir, normalized.replace(/\.(js|mjs|cjs)$/u, ""))) ?? trySourceFile(path.join(pkgDir, normalized));
  }
  if (normalized.startsWith("lib/")) {
    const rel = normalized.slice("lib/".length).replace(/\.(js|mjs|cjs)$/u, "");
    return trySourceFile(path.join(pkgDir, "src", rel));
  }
  return trySourceFile(path.join(pkgDir, normalized.replace(/\.(js|mjs|cjs)$/u, "")));
}

function extractDefaultExportTarget(entry) {
  if (!entry) return undefined;
  if (typeof entry === "string") return entry;
  if (typeof entry === "object") {
    return entry.import ?? entry.default ?? entry.module;
  }
  return undefined;
}

export function createDshSourceResolver(repoRoot, { target = "worker" } = {}) {
  const dshRoot = path.join(repoRoot, ".submodules/deepseek-harness");
  const typertRoot = path.join(repoRoot, ".artifacts/typert");
  const packages = new Map();

  const manifests = [
    ...walkPackageManifests(path.join(dshRoot, "packages")),
    ...walkPackageManifests(path.join(dshRoot, "vendor")),
    ...walkPackageManifests(path.join(repoRoot, "packages")),
  ];

  for (const manifestPath of manifests) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (typeof manifest.name === "string") {
      packages.set(manifest.name, {
        dir: path.dirname(manifestPath),
        manifest,
      });
    }
  }

  return function resolveWorkspaceSpecifier(specifier) {
    if (!specifier.startsWith("@deepseek-ai/") && !specifier.startsWith("@dshfast/")) {
      return undefined;
    }

    const parts = specifier.split("/");
    if (parts.length < 2) return undefined;
    const pkgName = `${parts[0]}/${parts[1]}`;
    const subpath = parts.slice(2).join("/");

    if (parts[0] === "@deepseek-ai") {
      const shortName = parts[1];
      if (subpath === "remote") {
        const remoteFile = path.join(typertRoot, "remote", shortName, "remote.js");
        if (fs.existsSync(remoteFile)) return remoteFile;
      }
      if (subpath === "typert") {
        const typertFile = path.join(typertRoot, "host", shortName, "typert.js");
        if (fs.existsSync(typertFile)) return typertFile;
      }
    }

    const pkg = packages.get(pkgName);
    if (!pkg) return undefined;

    if (subpath === "") {
      if (target === "browser" && pkgName === "@deepseek-ai/dsh-client-web") {
        const bootFile = path.join(pkg.dir, "src/boot.tsx");
        if (fs.existsSync(bootFile)) return bootFile;
      }
      const fromExports = libPathToSourceCandidate(pkg.dir, extractDefaultExportTarget(pkg.manifest.exports?.["."]));
      if (fromExports) return fromExports;
      return trySourceFile(path.join(pkg.dir, "src/index"));
    }

    if (subpath === "client") {
      const fromExports = libPathToSourceCandidate(pkg.dir, extractDefaultExportTarget(pkg.manifest.exports?.["./client"]));
      if (fromExports) return fromExports;
      for (const candidate of ["src/client/index", "src/client", "src/fetch/client", "src/index"]) {
        const hit = trySourceFile(path.join(pkg.dir, candidate));
        if (hit) return hit;
      }
    }

    if (subpath.startsWith("src/")) {
      const hit = trySourceFile(path.join(pkg.dir, subpath));
      if (hit) return hit;
    }

    const exactExport = extractDefaultExportTarget(pkg.manifest.exports?.[`./${subpath}`]);
    if (exactExport) {
      const hit = libPathToSourceCandidate(pkg.dir, exactExport);
      if (hit) return hit;
    }

    if (pkg.manifest.exports && typeof pkg.manifest.exports === "object") {
      for (const [expKey, expVal] of Object.entries(pkg.manifest.exports)) {
        if (!expKey.startsWith("./") || !expKey.includes("*")) continue;
        const [prefix, suffix] = expKey.slice(2).split("*");
        if (subpath.startsWith(prefix) && subpath.endsWith(suffix)) {
          const matched = subpath.slice(prefix.length, subpath.length - suffix.length);
          const targetPattern = extractDefaultExportTarget(expVal);
          if (typeof targetPattern === "string") {
            const hit = libPathToSourceCandidate(pkg.dir, targetPattern.replace("*", matched));
            if (hit) return hit;
          }
        }
      }
    }

    return trySourceFile(path.join(pkg.dir, "src", subpath));
  };
}

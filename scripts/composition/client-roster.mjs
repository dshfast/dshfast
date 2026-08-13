import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const EXCLUDED_CLIENT_PACKAGES = new Set([
  // Workers uses WorkersDirectoryPicker (`kind: 'browse'`), paired with
  // `@deepseek-ai/dsh-client-ui-directory-picker-browse`; mounting `-native` too
  // would double-register the single-owner directoryFlow UI slots.
  "@deepseek-ai/dsh-client-ui-directory-picker-native",
  // Dev-only SSE bundle-watcher; static production bundles have no `/plugins/events` watcher.
  "@deepseek-ai/dsh-client-hmr",
]);

const CLIENT_ENTRY_CANDIDATES = [
  "src/client/index.ts",
  "src/client/index.tsx",
  "src/client.ts",
  "src/client.tsx",
  "src/index.ts",
  "src/index.tsx",
];

function walkPackageManifests(dir, out = []) {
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

function resolveClientSourceEntry(pkgDir) {
  for (const rel of CLIENT_ENTRY_CANDIDATES) {
    const candidate = path.join(pkgDir, rel);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`client-roster: cannot locate client source entry under ${pkgDir}`);
}

export function discoverClientRoster(sourceRoot) {
  const manifests = [
    ...walkPackageManifests(path.join(sourceRoot, "packages")),
    ...walkPackageManifests(path.join(sourceRoot, "vendor")),
  ];

  const rows = [];
  for (const manifestPath of manifests) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const client = manifest?.dsh?.client;
    if (!client || client.platform !== "web") continue;
    if (EXCLUDED_CLIENT_PACKAGES.has(manifest.name)) continue;

    const pkgDir = path.dirname(manifestPath);
    const sourcePath = resolveClientSourceEntry(pkgDir);
    const inject = Array.isArray(client.inject) ? [...client.inject] : [];
    const immediately = client.immediately === true;
    const entryDigest = createHash("sha256")
      .update(`${manifest.name}@${manifest.version}:${inject.join(",")}:${String(immediately)}`)
      .digest("hex")
      .slice(0, 12);

    rows.push({
      id: manifest.name,
      version: manifest.version,
      sourcePath,
      rev: entryDigest,
      url: `/plugins/${manifest.name}/client.js?rev=${entryDigest}`,
      inject,
      immediately,
    });
  }

  rows.sort((a, b) => a.id.localeCompare(b.id));

  const graphRev = createHash("sha256")
    .update(rows.map((r) => `${r.id}:${r.rev}`).join("|"))
    .digest("hex")
    .slice(0, 16);

  const bootGraph = {
    rev: graphRev,
    entries: rows.map((row) => ({
      id: row.id,
      url: row.url,
      rev: row.rev,
      ...(row.inject.length > 0 ? { inject: row.inject } : {}),
      ...(row.immediately ? { immediately: true } : {}),
    })),
  };

  return {
    bootGraph,
    clientEntries: rows,
  };
}

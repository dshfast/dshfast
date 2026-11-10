#!/usr/bin/env node
/**
 * Drift guard: the locale-label fork must stay "official + approved edits".
 *
 * The fork permanently replaces `@deepseek-ai/dsh-client-locale`, so an unmarked
 * upstream drift would silently ship an almost-official locale implementation.
 * This check re-derives the fork from the pinned official source and fails on any
 * unapproved difference, on a missing replacement anchor (official changed the text the
 * replacement depends on), or when `dshfast.forkOf.commit` no longer matches the
 * pinned commit.
 *
 * Upgrade procedure (ADR §9.5): bump the pin → run this check → judge each new
 * difference → sync official behavior / keep and register our own → the check must
 * return to exactly the explicitly approved edits.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const FORK_ROOT = "packages/client/dshfast-client-locale-label";
const FORK_INDEX = "client/index.ts";

// Exact upstream values. A change in translation or key requires a fresh review.
const OFFICIAL_LOCAL_BUILD = {
  de: "Lokaler DSH-Build",
  en: "DSH Local Build",
  es: "Compilación local de DSH",
  fr: "Version locale de DSH",
  ja: "DSHローカルビルド",
  pt: "Versão local do DSH",
  ru: "Локальная сборка DSH",
  zh: "DSH 本地构建",
};

/** Approved differences, expressed as deterministic single-hit edits. */
export const APPROVED_EDITS = Object.freeze([
  {
    file: FORK_INDEX,
    name: "config-reexport",
    from: "export type { LanguageOptionRow, LanguageRowState } from './settings-store.ts'\n",
    to: "export type { LanguageOptionRow, LanguageRowState } from './settings-store.ts'\nexport { Config } from '../index.ts'\n",
  },
  {
    file: FORK_INDEX,
    name: "zh-display-label",
    from: "  zh: { label: '中文', fallback: 'en' },",
    to: "  zh: { label: '简体中文', fallback: 'en' },",
  },
  {
    file: FORK_INDEX,
    name: "document-language-id",
    from: "  const language = snapshot.active === 'zh' ? 'zh-CN' : snapshot.active",
    to: "  const language = snapshot.active",
  },
  {
    file: FORK_INDEX,
    name: "site-title-host-import",
    from: "import { createLanguageRowStore } from './settings-store.ts'\n",
    to: "import { createLanguageRowStore } from './settings-store.ts'\nimport type {} from '@dshfast/client-site-config/client'\nimport { createSiteTitleLocaleFace, localizeDshName } from '@dshfast/client-site-config/title-face'\n",
  },
  {
    file: FORK_INDEX,
    name: "site-title-host-dependency",
    from: "export const inject = ['slots', 'remote', 'configForms']",
    to: "export const inject = ['slots', 'remote', 'configForms', 'siteConfig']",
  },
  {
    file: FORK_INDEX,
    name: "site-title-locale-face",
    from: "  ctx.slots.installLocale(locale)",
    to: "  const titleFace = createSiteTitleLocaleFace(locale, ctx.siteConfig)\n  ctx.effect(() => () => { titleFace.dispose() }, 'locale: public site title')\n  ctx.slots.installLocale(titleFace)",
  },
  {
    file: FORK_INDEX,
    name: "dsh-home-comment",
    from: "   * different browser sharing the same DSH home. Only the render notification\n",
    to: "   * different browser sharing the same dsh home. Only the render notification\n",
  },
  {
    file: FORK_INDEX,
    name: "official-plugin-display-names",
    from: "      : Object.entries(localeOrDicts)\n",
    to: "      : Object.entries(localeOrDicts).map(([id, entries]) => [id, localizeDshName(ns, entries)])\n",
  },
  ...Object.entries(OFFICIAL_LOCAL_BUILD).map(([id, label]) => ({
    file: `locales/${id}.ts`,
    name: `local-build-${id}`,
    from: `  'brand.localBuild': '${label}',\n`,
    to: `  'brand.localBuild': '${label.replace("DSH", "dsh")}',\n`,
  })),
]);
const editsByFile = Map.groupBy(APPROVED_EDITS, edit => edit.file);

const listFiles = (root, base = root) => {
  const out = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(path, base));
    else out.push(relative(base, path).split("\\").join("/"));
  }
  return out.sort();
};

/**
 * @param {{ forkSrc: string, officialSrc: string, pinCommit: string, forkCommit: string, forkPackage: string, forkPath: string }} input
 * @returns {string[]} violations; empty means the fork is exactly official + approved edits
 */
export function verifyLocaleFork({ forkSrc, officialSrc, pinCommit, forkCommit, forkPackage, forkPath }) {
  const errors = [];
  if (forkPackage !== "@deepseek-ai/dsh-client-locale") errors.push(`dshfast.forkOf.package must be @deepseek-ai/dsh-client-locale, got ${String(forkPackage)}`);
  if (forkPath !== "packages/client/locale") errors.push(`dshfast.forkOf.path must be packages/client/locale, got ${String(forkPath)}`);
  if (forkCommit !== pinCommit) errors.push(`dshfast.forkOf.commit ${String(forkCommit)} does not match the pinned commit ${pinCommit}; bump the fork registration together with the pin`);
  if (!existsSync(forkSrc)) return [...errors, `fork source missing: ${forkSrc}`];
  if (!existsSync(officialSrc)) return [...errors, `pinned official source missing: ${officialSrc}`];

  const forkFiles = listFiles(forkSrc);
  const officialFiles = listFiles(officialSrc);
  const missing = officialFiles.filter(file => !forkFiles.includes(file));
  const extra = forkFiles.filter(file => !officialFiles.includes(file));
  for (const file of missing) errors.push(`fork is missing official file src/${file}`);
  for (const file of extra) errors.push(`fork has file src/${file} that the pinned official package does not have`);
  for (const file of editsByFile.keys()) {
    if (!officialFiles.includes(file)) errors.push(`pinned official file src/${file} required by approved edits is missing`);
  }
  if (errors.length > 0) return errors;

  for (const file of officialFiles) {
    const official = readFileSync(join(officialSrc, file));
    const fork = readFileSync(join(forkSrc, file));
    const edits = editsByFile.get(file);
    if (!edits) {
      if (!official.equals(fork)) errors.push(`unapproved difference in src/${file}`);
      continue;
    }

    let expected = official.toString("utf8");
    const priorErrors = errors.length;
    for (const edit of edits) {
      const hits = expected.split(edit.from).length - 1;
      if (hits !== 1) {
        errors.push(`approved edit "${edit.name}" matched ${hits} times in the pinned official ${file}; the official source changed and the fork needs a manual sync (ADR §9.5)`);
        continue;
      }
      expected = expected.replace(edit.from, edit.to);
    }
    if (errors.length === priorErrors && !fork.equals(Buffer.from(expected))) {
      errors.push(`src/${file} differs from "pinned official + approved edits" (${edits.map(edit => edit.name).join(", ")})`);
    }
  }
  return errors;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pinCommit = JSON.parse(readFileSync(join(repoRoot, "dsh-source.lock.json"), "utf8")).commit;
  const manifest = JSON.parse(readFileSync(join(repoRoot, FORK_ROOT, "package.json"), "utf8"));
  const errors = verifyLocaleFork({
    forkSrc: join(repoRoot, FORK_ROOT, "src"),
    officialSrc: join(repoRoot, ".submodules/deepseek-harness/packages/client/locale/src"),
    pinCommit,
    forkCommit: manifest.dshfast?.forkOf?.commit,
    forkPackage: manifest.dshfast?.forkOf?.package,
    forkPath: manifest.dshfast?.forkOf?.path,
  });
  if (errors.length > 0) {
    console.error(`locale fork drift: ${errors.length} violation(s)`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exitCode = 1;
  } else {
    console.log(`locale fork drift: src/ equals the pinned official package plus ${APPROVED_EDITS.length} approved edits (${APPROVED_EDITS.map(edit => edit.name).join(", ")}) at ${pinCommit.slice(0, 8)}`);
  }
}

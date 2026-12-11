#!/usr/bin/env node
import { OFFICIAL_AGENT_PRESET_IDS } from "../../../packages/boot/dshfast-agent-presets/src/index.ts";
import { createRequire } from "node:module";
import { buildContext, cliProductRoot, outputPath } from "../../../scripts/build/product-paths.mjs";
/**
 * Extract the official Agent preset declarations from the pinned upstream
 * submodule into a build-generated client module. The extractor parses
 * `config.plugins` with the pinned loader's declared YAML dialect
 * (JSON_SCHEMA + the vendor JsExpr type) and dumps it with the same js-yaml
 * `{ noRefs: true, lineWidth: -1 }` options; the pinned vendor schema source is
 * asserted before use so a pin change cannot silently drift the dialect.
 *
 * Usage: node apps/web/scripts/generate-preset-declarations.mjs [--check]
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { registerOfficialSourceHooks } from "../../../scripts/build/official-source-hook.mjs";
import { readThinkPresetRows } from "../../../scripts/composition/think-composition.mjs";

/** Official preset ids covered by the shipped bundle declarations. */
export const OFFICIAL_PRESET_IDS = OFFICIAL_AGENT_PRESET_IDS;
const ROOT = resolve(import.meta.dirname, "../../..");
const TARGET = "packages/client/dshfast-client-session-adapter/src/client/official-preset-declarations.generated.ts";

let officialProjection;
let officialYaml;
/** Load the official projection and Include YAML implementation from the pinned source once. */
async function officialPresetTools(root) {
  if (officialProjection !== undefined && officialYaml !== undefined) return { definitionComposition: officialProjection, ...officialYaml };
  registerOfficialSourceHooks(root);
  const [compositionModule, includeModule] = await Promise.all([
    import("@deepseek-ai/dsh-agent-preset-registry/src/composition-inventory.ts"),
    import("@deepseek-ai/cordis-plugin-include"),
  ]);
  officialProjection = compositionModule.definitionComposition;
  officialYaml = { parseEntryYaml: includeModule.parseEntryYaml, stringifyEntryYaml: includeModule.stringifyEntryYaml };
  return { definitionComposition: officialProjection, ...officialYaml };
}

/** The loader-context evaluator is deliberately absent during build: report conditional. */
function evaluateExpression(expression) {
  throw new Error(`external !!js disabled expression cannot be evaluated at build time: ${expression}`);
}

/**
 * Read the pinned package exports and produce the official documents.
 * @param {string} [root] repository root.
 * @returns {Promise<{ lock: any, declarations: Record<string, { source: string, content: string }>, generated: string }>}.
 */
export async function loadOfficialDeclarations(root = ROOT) {
  const lock = JSON.parse(await readFile(resolve(buildContext(root).baseRoot, "dsh-source.lock.json"), "utf8"));
  const sourceRoot = resolve(buildContext(root).baseRoot, lock.referencePath);
  const webApp = resolve(sourceRoot, "packages/bundle/web-app");
  // The loader's own dialect lives in the pinned vendor source, and readDocument
  // calls stringifyEntryYaml(plugins, { lineWidth: -1 }) directly.
  const includeSource = await readFile(resolve(sourceRoot, "vendor/include/src/index.ts"), "utf8");
  for (const marker of [
    "tag: 'tag:yaml.org,2002:js'",
    "resolve: (source) => ({ __jsExpr: source })",
    "export function parseEntryYaml(content: string): unknown",
    "export function stringifyEntryYaml(value: unknown, options: EntryYamlStringifyOptions = {}): string",
  ]) {
    if (!includeSource.includes(marker)) throw new Error(`pinned entryListSchema changed; re-audit the declaration extractor (${marker})`);
  }
  const packageJson = JSON.parse(await readFile(resolve(webApp, "package.json"), "utf8"));
  const expected = "./presets/*.patch.yml";
  if (packageJson.name !== "@deepseek-ai/dsh-web-app" || packageJson.exports?.[expected] !== expected) {
    throw new Error("pinned @deepseek-ai/dsh-web-app does not export ./presets/*.patch.yml");
  }
  const patches = packageJson.dsh.bundle.patch.filter(path => path.startsWith("./presets/"));
  const expectedPatches = OFFICIAL_PRESET_IDS.map(id => `./presets/${id}.patch.yml`);
  if (patches.length !== expectedPatches.length || patches.some((path, index) => path !== expectedPatches[index])) {
    throw new Error("official Web preset declarations changed; review their order and Workers availability");
  }
  const declarations = {};
  const officialRows = {};
  const { definitionComposition, parseEntryYaml, stringifyEntryYaml } = await officialPresetTools(root);
  for (const id of OFFICIAL_PRESET_IDS) {
    const file = resolve(webApp, "presets", `${id}.patch.yml`);
    const parsed = parseEntryYaml(await readFile(file, "utf8"));
    const row = Array.isArray(parsed) ? parsed[0]?.insert?.[0] : undefined;
    const config = row?.config;
    if (row?.name !== "@deepseek-ai/dsh-agent-preset" || config?.id !== id || !Array.isArray(config?.plugins)) {
      throw new Error(`unexpected official preset declaration shape in ${id}.patch.yml`);
    }
    declarations[id] = {
      source: `@deepseek-ai/dsh-web-app/presets/${id}.patch.yml`,
      content: stringifyEntryYaml(config.plugins, { lineWidth: -1 }),
    };
    const projection = definitionComposition(config.plugins, evaluateExpression);
    if ("broken" in projection) throw new Error(`official preset ${id} composition is invalid: ${projection.broken}`);
    officialRows[id] = projection.rows;
  }
  const thinkRows = readThinkPresetRows(root).map(({ id, module }) => ({ entryId: id, moduleName: module, enabled: true }));
  const generated = `/**
 * Generated from pinned official preset declarations. Do not edit by hand.
 * Regenerate with: node apps/web/scripts/generate-preset-declarations.mjs
 * Source: ${lock.repository} ${lock.tag} (${lock.commit})
 */
export interface OfficialPresetDeclaration {
  /** Package export the declaration came from. */
  readonly source: string;
  /** Entry-list YAML for the preset's declared plugins, matching official readDocument. */
  readonly content: string;
}

/** The shipped preset declarations, keyed by official preset id. */
export const OFFICIAL_PRESET_DECLARATIONS = ${JSON.stringify(declarations, null, 2)} as const;

/** One composition row read from a pinned declaration or generated Think metadata. */
export interface GeneratedPresetRow {
  readonly entryId: string | null;
  readonly moduleName: string;
  readonly enabled: boolean | "conditional";
  readonly condition?: string;
}

/** Official preset composition rows, flattened from the pinned declarations. */
export const OFFICIAL_PRESET_ROWS: Record<string, readonly GeneratedPresetRow[]> = ${JSON.stringify(officialRows, null, 2)};

/** The composition rows generated from the Think packages' dshfast.agent metadata. */
export const THINK_PRESET_ROWS: readonly GeneratedPresetRow[] = ${JSON.stringify(thinkRows, null, 2)};

/** Official preset ids that the declarations cover. */
export const OFFICIAL_PRESET_IDS = ${JSON.stringify(OFFICIAL_PRESET_IDS)} as const;
`;
  return { lock, declarations, officialRows, thinkRows, generated };
}

async function main() {
  const { lock, generated, officialRows, thinkRows } = await loadOfficialDeclarations(cliProductRoot());
  const target = outputPath(cliProductRoot(), TARGET);
  if (process.argv.includes("--check")) {
    const current = await readFile(target, "utf8").catch(() => "");
    if (current !== generated) {
      console.error("official preset declarations are stale; run node apps/web/scripts/generate-preset-declarations.mjs");
      process.exit(1);
    }
    console.log(`official preset declarations: ${OFFICIAL_PRESET_IDS.length} documents, ${Object.values(officialRows).reduce((count, rows) => count + rows.length, 0)} declaration rows and ${thinkRows.length} Think rows match ${lock.tag} (${lock.commit.slice(0, 12)})`);
  } else {
    await writeFile(target, generated);
    console.log(`official preset declarations: wrote ${OFFICIAL_PRESET_IDS.length} documents, ${Object.values(officialRows).reduce((count, rows) => count + rows.length, 0)} declaration rows and ${thinkRows.length} Think rows from ${lock.tag}`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();

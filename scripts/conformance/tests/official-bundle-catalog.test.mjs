import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { catalogTarget, loadOfficialBundleCatalog } from '../../composition/generate-official-bundle-catalog.mjs';
import { officialPackages, repoRoot } from '../lib.mjs';

test('offline bundle metadata preserves pinned resources except for the dsh display name', async () => {
  const { entries, source, commit } = await loadOfficialBundleCatalog();
  const { OPTIONAL_BUNDLES, ON_DEMAND_BUNDLES, OFFICIAL_ON_DEMAND_CATALOG, HIDDEN_BUNDLES, MORE_BUNDLES } = await import('@deepseek-ai/dsh-official-bundles');
  assert.equal(entries.length, 23);
  assert.ok(!entries.some(row => row.name === '@deepseek-ai/dsh-deepseek-chat-import'), 'chat import now belongs to the Web composition');
  assert.deepEqual(entries.map(row => row.name), [...OPTIONAL_BUNDLES, ...ON_DEMAND_BUNDLES]);
  assert.equal(source, readFileSync(join(repoRoot, catalogTarget), 'utf8'), 'pin/resource changes require regenerating the production catalog');
  assert.equal(commit, JSON.parse(readFileSync(join(repoRoot, 'dsh-source.lock.json'), 'utf8')).commit);
  assert.doesNotMatch(source, /^import\s|\b(?:require|import)\s*\(/mu, 'browser catalog is data, never optional runtime or Node imports');
  const packages = officialPackages(repoRoot);
  for (const row of entries) {
    if (row.source === 'on-demand') {
      assert.deepEqual(row.meta, OFFICIAL_ON_DEMAND_CATALOG.find(entry => entry.packageName === row.name).meta);
      assert.doesNotMatch(JSON.stringify([row.meta.title, row.meta.description]), /\bDSH\b/u);
      continue;
    }
    const { manifest, directoryPath } = packages.get(row.name);
    assert.equal(row.originalListedByDefault, manifest.dsh.bundle.listedByDefault ?? true);
    for (const locale of ['en', 'zh', 'ja', 'es', 'fr', 'de', 'pt', 'ru']) {
      const meta = JSON.parse(readFileSync(join(directoryPath, 'locale', `${locale}.json`), 'utf8')).meta;
      assert.equal(row.meta.title[locale], meta.title.replace(/\bDSH\b/gu, 'dsh'));
      assert.equal(row.meta.description[locale], meta.description.replace(/\bDSH\b/gu, 'dsh'));
    }
    assert.equal(row.meta.icon, `data:image/svg+xml;base64,${readFileSync(join(directoryPath, manifest.icon)).toString('base64')}`, 'artwork comes from the exported manifest icon declaration');
  }
  assert.deepEqual(entries.filter(row => !row.originalListedByDefault).map(row => row.name).sort(), [
    '@deepseek-ai/dsh-experimental-liveshare', '@deepseek-ai/dsh-experimental-ralph-bundle', '@deepseek-ai/dsh-experimental-session-search',
  ], 'the pinned discovery policy stays auditable');
  const visible = entries.filter(row => !HIDDEN_BUNDLES.has(row.name));
  assert.equal(visible.length, 20, 'unchanged official Hidden policy excludes hidden bundles');
  assert.equal(visible.filter(row => !MORE_BUNDLES.includes(row.name)).length, 7, 'explicitly visible unavailable catalog offers seven main-list cards and twenty visible cards');
});

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import test from 'node:test';
import { withDshName } from '../../../../scripts/conformance/dsh-naming.mjs';
const root = resolve(import.meta.dirname, '../../../..');
const source = resolve(root, '.submodules/deepseek-harness/packages/client/ui-schedule');
const fork = resolve(import.meta.dirname, '..');
const read = path => readFileSync(path, 'utf8');
const files = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(resolve(directory, entry.name)) : [resolve(directory, entry.name)]);

test('the complete Schedule fork matches the pin with the pre-create Host hook and lowercase dsh recommendations', () => {
  const manifest = JSON.parse(read(resolve(fork, 'package.json')));
  const pin = JSON.parse(read(resolve(root, 'dsh-source.lock.json')));
  assert.equal(manifest.dshfast.forkOf.commit, pin.commit);
  assert.equal(manifest.dshfast.client.replaces, '@deepseek-ai/dsh-client-ui-schedule');
  assert.equal(manifest.dshfast.client.origin, 'fork');
  for (const folder of ['src', 'locale']) for (const file of files(resolve(source, folder))) {
    const path = relative(source, file);
    let actual = read(resolve(fork, path));
    if (path === 'src/client/TaskManagerPage.tsx') {
      for (const addition of ['  /** Optional Host account gate before opening a manual task draft. */\n  readonly onBeforeCreate?: () => boolean\n', '    if (props.onBeforeCreate?.() === false) return\n']) {
        assert.equal(actual.split(addition).length - 1, 1);
        actual = actual.replace(addition, '');
      }
    }
    const expected = read(file);
    assert.equal(actual, path === 'src/client/recommendation-locales.ts' ? withDshName(expected, 16) : expected, path);
  }
  assert.equal(read(resolve(fork, 'LICENSE')), read(resolve(root, '.submodules/deepseek-harness/LICENSE')));
  const profile = JSON.parse(read(resolve(root, 'apps/web/composition.profile.json')));
  assert.equal(profile.client.find(row => row.name === '@deepseek-ai/dsh-client-ui-schedule').disabled, true);
});

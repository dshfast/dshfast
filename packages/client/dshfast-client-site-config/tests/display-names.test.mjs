import assert from 'node:assert/strict';
import test from 'node:test';
import { localizeDshName } from '../src/client/title-face.ts';

test('reviewed official messages use the short name before any interpolation', async () => {
  const dictionaries = [
    ['actionCards', 'action-cards', 'locales', ['settings.description']],
    ['chat', 'chat', 'locale', ['message.failure.interrupted']],
    ['conversation', 'conversation', 'locales', ['error.sessionInUse']],
    ['creationRecommendations', 'creation-recommendations', 'locales', ['restart-required']],
    ['pluginRecommendations', 'plugin-recommendations', 'locales', ['version-error', 'restart-required']],
    ['sidebarBrowser', 'sidebar-browser', 'locales', ['error.application-origin']],
  ];
  for (const [namespace, name, file, keys] of dictionaries) {
    const translations = await import(`../../../../.submodules/deepseek-harness/packages/client/ui-${name}/src/client/${file}.ts`);
    for (const id of ['zh', 'en', 'ja', 'de', 'es', 'fr', 'pt', 'ru']) {
      const original = Object.freeze({ ...translations[id] });
      const expected = { ...original };
      for (const key of keys) {
        assert.match(original[key], /DSH/, `${namespace}/${id}/${key}`);
        expected[key] = original[key].replaceAll('DSH', 'dsh');
      }
      assert.deepEqual(localizeDshName(namespace, original), expected);
    }
  }
});

test('other keys and technical identifiers survive registration unchanged', () => {
  const key = 'message.failure.interrupted';
  const template = Object.freeze({ [key]: 'DSHの設定 {message} DSH_HOST __DSH_BOOT__', other: 'DSH' });
  assert.strictEqual(localizeDshName('custom', template), template);
  const copy = localizeDshName('chat', template);
  assert.deepEqual(copy, { [key]: 'dshの設定 {message} DSH_HOST __DSH_BOOT__', other: 'DSH' });
  assert.strictEqual(localizeDshName('chat', copy), copy);
});

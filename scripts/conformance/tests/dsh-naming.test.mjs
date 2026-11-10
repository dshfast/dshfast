import assert from 'node:assert/strict';
import test from 'node:test';
import { withDshName } from '../dsh-naming.mjs';

test('dsh display names can touch CJK text without changing technical identifiers', () => {
  const source = 'DSH-plugin 运行DSH工具 DSHの設定 DSH_HOST __DSH_BOOT__ isDSHRemoteError DSHFAST_APP';
  assert.equal(withDshName(source, 3), 'dsh-plugin 运行dsh工具 dshの設定 DSH_HOST __DSH_BOOT__ isDSHRemoteError DSHFAST_APP');
  assert.throws(() => withDshName(source, 2), /Unexpected number/);
  assert.throws(() => withDshName(source, 4), /Unexpected number/);
});

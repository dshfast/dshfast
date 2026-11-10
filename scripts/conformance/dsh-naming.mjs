import assert from 'node:assert/strict';

// ASCII boundaries allow adjacent CJK text and protect identifiers like DSH_HOST.
const displayName = /(?<![A-Za-z0-9_])DSH(?![A-Za-z0-9_])/g;

export function normalizeDshName(source) {
  return source.replace(displayName, 'dsh');
}

// Compare each fork with its pinned source after the reviewed spelling changes.
export function withDshName(source, expectedCount) {
  assert.equal(source.match(displayName)?.length ?? 0, expectedCount, 'Unexpected number of upstream dsh display names');
  return normalizeDshName(source);
}

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
registerHooks({ resolve(specifier, context, next) {
  if (specifier === '@dshfast/site-config') return { url: new URL('../../../boot/dshfast-site-config/src/index.ts', import.meta.url).href, shortCircuit: true };
  return next(specifier, context);
} });
const { createSiteConfigService } = await import('../src/client/service.ts');
test('public snapshot refresh notifies consumers and a failed read retains the last good name', async () => {
  let reads = 0, changed = 0;
  const service = createSiteConfigService(async () => { reads++; return reads === 1 ? Response.json({ brand: { name: 'Saved brand' }, links: {}, environmentLabel: 'Staging' }) : new Response('', { status: 503 }); });
  const before = service.getSnapshot();
  assert.equal(service.getSnapshot(), before);
  assert.equal(before.publishedBrandName, undefined);
  service.subscribe(() => { changed++; });
  assert.equal(await service.refresh(), true);
  const published = service.getSnapshot();
  assert.equal(published.config.brand.name, 'Saved brand');
  assert.equal(published.publishedBrandName, 'Saved brand');
  assert.equal(changed, 1);
  assert.equal(await service.refresh(), false);
  assert.equal(service.getSnapshot(), published);
  assert.equal(changed, 1);
});
test('older public reads cannot overwrite a newer refresh after saving', async () => {
  const pending = [];
  const service = createSiteConfigService(() => new Promise(resolve => pending.push(resolve)));
  const old = service.refresh(), current = service.refresh();
  pending[1](Response.json({ brand: { name: 'New' } }));
  assert.equal(await current, true);
  pending[0](Response.json({ brand: { name: 'Old' } }));
  assert.equal(await old, false);
  assert.equal(service.getSnapshot().config.brand.name, 'New');
});
test('disposed service neither reads nor publishes', async () => {
  let reads = 0;
  const service = createSiteConfigService(async () => { reads++; return Response.json({ brand: { name: 'Unused' } }); });
  service.dispose();
  assert.equal(await service.refresh(), false);
  assert.equal(reads, 0);
});

test('missing product names keep other public fields without identifying the template as the tenant', async () => {
  const unavailable = createSiteConfigService(async () => new Response('', { status: 503 }));
  assert.equal(await unavailable.refresh(), false);
  assert.equal(unavailable.getSnapshot().publishedBrandName, undefined);
  for (const brand of [{ logoLight: '/custom.svg' }, { name: '  ' }]) {
    const service = createSiteConfigService(async () => Response.json({ brand, links: { docs: 'https://docs.example.test' } }));
    assert.equal(await service.refresh(), true);
    assert.equal(service.getSnapshot().publishedBrandName, undefined);
    assert.equal(service.getSnapshot().config.links.docs, 'https://docs.example.test');
    assert.equal(service.getSnapshot().config.brand.logoLight, brand.logoLight);
  }
});

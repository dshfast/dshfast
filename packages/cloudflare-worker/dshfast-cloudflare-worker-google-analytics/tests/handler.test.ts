import assert from 'node:assert/strict';
import test from 'node:test';
import { indexingPolicy } from '../../../boot/dshfast-public-pages/src/index.ts';
import type { GoogleAnalyticsConfig } from '../../../boot/dshfast-site-config/src/index.ts';
import { resolveDeploymentSiteSettings } from '../../../boot/dshfast-site-config/src/settings.ts';
import { createPublicPages } from '../../dshfast-cloudflare-worker-public-pages/src/index.ts';
import { createPageViewFrame, FRAME_PATH, pageViewScript } from '../src/pageviews.ts';
import { apply } from '../src/index.ts';

const origin = 'https://deployed.example.test';
const env = { AUTH_BASE_URL: origin, SITE_DEPLOYMENT_ENVIRONMENT: 'production', SITE_INDEXING_ENABLED: 'false' };
const pages = createPublicPages();
const nastyTitle = 'Public </script> headline';
pages.register('cloudflare:worker:publication', { list: () => [
  { path: '/guide', access: 'public', status: 'published', publishedAt: '2020-01-01', indexable: false, availableLocales: ['en'], copy: {en: { title: nastyTitle }} },
  { path: '/draft', access: 'public', status: 'draft', indexable: false, availableLocales: ['en'] },
] });
const values = { ...resolveDeploymentSiteSettings({}), analytics: {google: { enabled: true, measurementId: 'G-TEST123456' }} };
const settings = { async read() { return { values, revision: 0, source: 'deployment' as const }; } };
const frame = createPageViewFrame(settings, pages);
const request = (path: string, dest = 'iframe', site = 'same-origin') =>
  new Request(origin + FRAME_PATH + '?path=' + encodeURIComponent(path), {headers: { 'sec-fetch-dest': dest, 'sec-fetch-site': site }});

test('production page views require an enabled ID and the configured origin independently of search indexing or conversion secrets', async () => {
  assert.match(await pageViewScript(pages, env, origin, values), /data-dsh-public-page-views/u);
  for (const bad of [{}, {...env, SITE_DEPLOYMENT_ENVIRONMENT:'staging'}, {...env, AUTH_BASE_URL:'http://localhost'}, {...env, AUTH_BASE_URL:'https://another.test'}, {...env, AUTH_BASE_URL:origin+'/sub'}]) {
    assert.equal(await pageViewScript(pages, bad, origin, values), '');
    assert.equal((await frame(request('/'), bad))?.status, 404);
  }
  for (const google of [{enabled:false, measurementId:'G-TEST123456'}, {enabled:true}, {enabled:true, measurementId:'bad'}]) {
    assert.equal(await pageViewScript(pages, env, origin, {...values, analytics: {google}}), '');
    const handler = createPageViewFrame({async read(){return {...await settings.read(),values:{...values,analytics:{google}}};}},pages);
    assert.equal((await handler(request('/'),env))?.status,404);
  }
});

test('staging page views require an explicit opt-in on the configured origin and never enable indexing', async () => {
  const stagingOrigin = 'https://staging.example.test';
  const staging = { AUTH_BASE_URL: stagingOrigin, SITE_DEPLOYMENT_ENVIRONMENT: 'staging', SITE_INDEXING_ENABLED: 'true' };
  const stagingId = 'G-STAGE12345';
  const enabled: GoogleAnalyticsConfig = { enabled: true, measurementId: stagingId, stagingEnabled: true };
  let google: GoogleAnalyticsConfig = enabled;
  const readValues = () => ({ ...values, analytics: { google } });
  const handler = createPageViewFrame({ async read() { return { ...await settings.read(), values: readValues() }; } }, pages);
  const frameRequest = (host: string, path = '/guide') => new Request(host + FRAME_PATH + '?path=' + encodeURIComponent(path), { headers: request(path).headers });

  assert.deepEqual(indexingPolicy(staging), { enabled: false });
  assert.match(await pageViewScript(pages, staging, stagingOrigin, readValues()), /data-dsh-public-page-views/u);
  const publicView = await handler(frameRequest(stagingOrigin), staging);
  assert.equal(publicView?.status, 200);
  const html = await publicView!.text();
  assert.ok(html.includes('gtag/js?id=' + stagingId));
  assert.ok(html.includes(stagingOrigin + '/guide'));
  for (const path of ['/app', '/zh/app', '/login', '/app/session/private', '/app/workspace/private', '/draft', '/zh/guide']) {
    assert.equal((await handler(frameRequest(stagingOrigin, path), staging))?.status, 404, path);
  }
  for (const host of [origin, 'https://preview.staging.example.test']) {
    assert.equal(await pageViewScript(pages, staging, host, readValues()), '');
    assert.equal((await handler(frameRequest(host), staging))?.status, 404);
  }
  for (const SITE_DEPLOYMENT_ENVIRONMENT of ['development', 'preview', '']) {
    const other = { ...staging, SITE_DEPLOYMENT_ENVIRONMENT };
    assert.equal(await pageViewScript(pages, other, stagingOrigin, readValues()), '');
    assert.equal((await handler(frameRequest(stagingOrigin), other))?.status, 404);
  }
  for (const disabled of [
    { ...enabled, enabled: false }, { ...enabled, measurementId: 'invalid' },
    { ...enabled, stagingEnabled: false }, { enabled: true, measurementId: stagingId },
  ]) {
    google = disabled;
    assert.equal(await pageViewScript(pages, staging, stagingOrigin, readValues()), '');
    assert.equal((await handler(frameRequest(stagingOrigin), staging))?.status, 404);
  }
});

test('only canonical published paths in their registered languages are eligible; private inputs never produce a tag',async()=>{
  for (const path of ['/app','/zh/app','/app/session/secret','/app/workspace/private','/login','/draft','/missing','/en','/zh/guide','//evil.test','/%61pp','/?email=test','#fragment','/guide?','/guide%3F']) {
    assert.equal((await frame(request(path),env))?.status,404,path);
  }
  for (const requestOverride of [request('/','document'),request('/','iframe','cross-site'),new Request(request('/').url+'&other=private',{headers:request('/').headers})]) {
    assert.equal((await frame(requestOverride,env))?.status,404);
  }
  for (const header of ['dnt', 'sec-gpc']) {
    const denied = request('/');
    denied.headers.set(header, '1');
    assert.equal((await frame(denied,env))?.status,404);
  }
  assert.equal(await frame(new Request(origin+'/api/site-analytics/google',{method:'POST'}),env),undefined);
  assert.equal((await frame(new Request(request('/'),{method:'POST'}),env))?.status,405);
  for(const path of ['/','/zh','/guide']){
    const response=await frame(request(path),env); assert.equal(response?.status,200,path);
    const directives = response!.headers.get('content-security-policy')!.split('; ');
    assert.ok(directives.includes('sandbox allow-scripts allow-same-origin'));
    assert.ok(directives.includes("script-src 'unsafe-inline' https://www.googletagmanager.com/gtag/js"));
    const endpoints = ['www.google-analytics.com', 'region1.google-analytics.com', 'region1.analytics.google.com']
      .map(host => 'https://' + host + '/g/collect').join(' ');
    for (const type of ['connect-src', 'img-src']) assert.ok(directives.includes(type + ' ' + endpoints));
    assert.equal(response!.headers.get('referrer-policy'),'no-referrer');
    const html=await response!.text();
    assert.ok(html.includes(origin+path)); assert.ok(html.includes('https://www.googletagmanager.com/gtag/js?id=G-TEST123456'));
    assert.ok(!html.includes(nastyTitle)); assert.ok(!html.includes('api_secret'));
    assert.equal((html.match(/gtag\('event', 'page_view'/gu) ?? []).length,1);
  }
});

test('only server conversions advertise the availability of the API secret',()=>{
  let service: any;
  apply({siteSettings:settings,publicPages:pages,provide(name:string,s:unknown){assert.equal(name,'siteAnalytics');service=s;},effect(){},inject(){}} as any);
  assert.equal(service.ready({}),false); assert.equal(service.ready({GOOGLE_ANALYTICS_API_SECRET:'  '}),false);
  assert.equal(service.ready({GOOGLE_ANALYTICS_API_SECRET:'fixture'}),true);
});

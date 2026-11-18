/** A real browser, built Worker, disposable D1 and Google's production gtag.js. No production credentials. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { localizePath } from '../../../packages/boot/dshfast-locale-path/src/index.ts';
import { acceptanceLaunchOptions, closeAcceptanceBrowser } from './acceptance-config.mjs';
import { startLocalWorker } from './serve-local.mjs';
import { serveOrigins } from '../tests/analytics/https-site.mjs';
import { publishedProvider } from '../tests/analytics/published-provider.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const site = 'https://analytics-product.example.test';
const staging = 'https://analytics-staging.example.test';
const stagingId = 'G-STAGETEST01';
const docs = 'https://analytics-documents.example.test';
const offline = process.argv.includes('--offline');
const liveId = process.env.DSH_ACCEPTANCE_LIVE_GA4_ID;
const propertyId = process.env.DSH_ACCEPTANCE_GA4_ID;
const id = liveId ?? propertyId ?? 'G-TEST123456';
const loopbackCollector = !liveId && !propertyId;
if (offline && !loopbackCollector) throw new Error('Offline acceptance requires a synthetic measurement ID');
assert.match(id, /^G-[A-Z0-9]{4,20}$/u);
if (process.env.CI && (liveId || process.env.DSH_ACCEPTANCE_GA4_ID)) throw new Error('CI uses its synthetic measurement ID and always intercepts collection');
const registrationToken = randomBytes(32).toString('hex');
const bindings = {
  AUTH_BASE_URL: site, SITE_DEPLOYMENT_ENVIRONMENT: 'production', SITE_INDEXING_ENABLED: 'false',
  AUTH_REGISTRATION_TOKEN: registrationToken, SITE_SEO_JSON: '{}', SITE_ADMIN_USER_IDS: '[]',
};
const output = process.env.DSH_ACCEPTANCE_OUT ?? join(root, '.artifacts/acceptance/google-analytics');
const report = {
  passed: false, transport: offline ? 'Offline browser fixture; local HTTPS collection' : liveId ? 'Google SDK; one live POST, remaining collection intercepted'
    : loopbackCollector ? 'Google SDK; one delayed loopback HTTPS POST, remaining collection intercepted' : 'Google property SDK; all collection intercepted',
  pageViews: [], checks: [],
};
const googleRequests = [], events = [], clientIds = [], errors = [], receipts = [];
const campaignCanaries = 'utm_source=PRIVATE_SOURCE&utm_medium=PRIVATE_MEDIUM&utm_campaign=PRIVATE_CAMPAIGN&gclid=PRIVATE_CLICK_ID&dclid=PRIVATE_DISPLAY_CLICK';
const collectorHosts = ['www.google-analytics.com', 'region1.google-analytics.com', 'region1.analytics.google.com'];
let browser, worker, origins, measuredRequest;
let loopbackPosts = 0;
const until = async (predicate, label) => {
  const deadline = Date.now() + 40_000;
  while (!predicate()) {
    if (errors.length) throw errors[0];
    assert.ok(Date.now() < deadline, label);
    await sleep(40);
  }
};
try {
  worker = await startLocalWorker({ overrides: bindings, forbidOutbound: true });
  let adminOrigin = site;
  const dispatch = (path, init) => worker.mf.dispatchFetch(adminOrigin + path, { ...init, redirect: 'manual' });
  const registered = await dispatch('/api/auth/sign-up/email', { method: 'POST',
    headers: { origin: site, 'content-type': 'application/json', 'x-dsh-registration-token': registrationToken },
    body: JSON.stringify({ email: 'ga-acceptance@example.test', name: 'Analytics admin', username: 'gaacceptance', password: randomBytes(32).toString('hex') }),
  });
  assert.equal(registered.status, 200, 'local Better Auth signup');
  const user = (await registered.json()).user;
  const privateValues = ['PRIVATE_', user.id];
  const cookie = registered.headers.get('set-cookie')?.match(/((?:__Secure-)?better-auth\.session_token=[^;]+)/u)?.[1];
  assert.ok(cookie);
  await worker.setBindings({ SITE_ADMIN_USER_IDS: JSON.stringify([user.id]) });
  const adminHeaders = () => ({ origin: adminOrigin, cookie, 'content-type': 'application/json' });
  async function readSettings() {
    const response = await dispatch('/api/site-settings', { headers: adminHeaders() });
    assert.equal(response.status, 200);
    const value = await response.json();
    assert.equal(value.canEdit, true, 'server verifies the actual account');
    return value;
  }
  async function save(google) {
    const current = await readSettings();
    const values = { ...current.values, analytics: { ...current.values.analytics, google } };
    const response = await dispatch('/api/site-settings', { method: 'PUT', headers: adminHeaders(), body: JSON.stringify({ expectedRevision: current.revision, values }) });
    assert.equal(response.status, 200, 'administrator can save browser page views with no API secret');
    assert.deepEqual((await readSettings()).values.analytics.google, google);
  }
  await save({ enabled: true, measurementId: id });
  report.checks.push('administrator enabled page views in isolated D1 with only the measurement ID');
  const shell = readFileSync(join(root, 'apps/web/.cloudflare/output/v0/workers/default/assets/index.html'), 'utf8');
  const renderDocs = publishedProvider({ bindings: { ...bindings, AUTH_BASE_URL: docs }, shell, readSettings });
  const appOrigins = [site, staging, docs];
  const hosts = [...appOrigins.map(origin => new URL(origin).hostname), ...(loopbackCollector ? collectorHosts : [])];
  origins = await serveOrigins(hosts, async request => {
    const url = new URL(request.url);
    if (loopbackCollector && collectorHosts.includes(url.hostname)) {
      assert.equal(url.pathname, '/g/collect'); assert.equal(request.method, 'POST');
      assert.equal(url.searchParams.get('tid'), 'G-TEST123456', 'only the CI sentinel may reach the loopback collector');
      loopbackPosts++;
      await sleep(1200);
      return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.origin === docs) return renderDocs(request);
    return worker.mf.dispatchFetch(request.url, {
      method: request.method, headers: Object.fromEntries(request.headers), redirect: 'manual',
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : Buffer.from(await request.arrayBuffer()),
    });
  });
  const options = acceptanceLaunchOptions();
  browser = await puppeteer.launch({ ...options, args: [...options.args, ...origins.browserArgs] });
  const page = await browser.newPage();
  await page.setBypassServiceWorker(true);
  await page.setCacheEnabled(false);
  await page.setRequestInterception(true);
  let sdkGate;
  async function route(request) {
    const url = new URL(request.url());
    if (appOrigins.includes(url.origin) || url.origin === origins.local) return request.continue();
    if (url.protocol === 'data:' || url.protocol === 'blob:') return request.continue();
    const googleSdk = url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js';
    const googleCollect = /(^|\.)(google-analytics\.com|analytics\.google\.com)$/u.test(url.hostname) && url.pathname === '/g/collect';
    assert.ok(googleSdk || googleCollect, 'unexpected third-party browser request to ' + url.origin + url.pathname);
    const frameOrigin = new URL(request.frame().url()).origin;
    assert.ok(appOrigins.includes(frameOrigin), 'measurement requests originate from a registered site');
    const expectedId = frameOrigin === staging ? stagingId : id;
    const body = await request.fetchPostData() ?? '';
    const headers = request.headers();
    const payload = decodeURIComponent(url.href + body + JSON.stringify(headers));
    assert.ok(privateValues.every(value => !payload.includes(value)), 'Google requests must exclude private identifiers and arbitrary user data');
    assert.ok(!headers.cookie && !headers.referer, 'Google requests exclude cookies and referrers');
    googleRequests.push(url.pathname);
    if (googleSdk) {
      assert.equal(url.searchParams.get('id'), expectedId);
      if (sdkGate) await sdkGate;
      if (offline) return request.respond({
        status: 200, contentType: 'application/javascript',
        headers: { 'access-control-allow-origin': '*' },
        body: readFileSync(new URL('../tests/analytics/tag-fixture.js', import.meta.url), 'utf8'),
      });
      return request.continue();
    }
    // A batched GA request contains one event per data line in addition to common query fields.
    for (const line of body.split('\n')) {
      const params = new URLSearchParams(url.search);
      for (const [key, value] of new URLSearchParams(line)) params.set(key, value);
      assert.equal(params.get('tid'), expectedId);
      assert.equal(params.get('en'), 'page_view');
      assert.equal(params.get('uid'), null);
      assert.ok(!params.get('dr'));
      assert.ok(params.get('dt'), 'every GA4 page_view includes a published page title');
      assert.match(params.get('cid') ?? '', /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u, 'each page view uses the per-view random client identifier');
      assert.notEqual(params.get('gcs'), 'G100', 'ordinary eligible public views do not assert denied analytics consent');
      clientIds.push(params.get('cid'));
      events.push(params.get('dl'));
    }
    if (!measuredRequest) {
      measuredRequest = request;
      if (liveId) return request.continue();
      if (loopbackCollector) {
        assert.ok(collectorHosts.includes(url.hostname), 'the controlled collection host must resolve to loopback');
        return request.continue();
      }
      await sleep(1200);
    }
    return request.respond({ status: 204, headers: { 'access-control-allow-origin': '*' } });
  }
  page.on('request', request => {
    route(request).catch(async error => {
      if (page.isClosed()) return;
      errors.push(error);
      await request.abort().catch(() => {});
    });
  });
  page.on('response', response => {
    if (response.request() === measuredRequest) {
      receipts.push(response.status());
      report.firstCollectionHttpStatus = response.status();
    }
  });
  async function oneView(location, navigate) {
    const before = events.length;
    await navigate();
    await until(() => events.length > before, 'no GA4 page_view for ' + location + ' (Google requests: ' + googleRequests.join(', ') + ')');
    await sleep(450);
    assert.deepEqual(events.slice(before), [location], 'exactly one canonical page view for ' + location);
    report.pageViews.push(location);
  }
  async function noGoogle(label, navigate) {
    const before = googleRequests.length;
    await navigate();
    await sleep(1250);
    assert.equal(googleRequests.length, before, label);
    if (errors.length) throw errors[0];
    report.checks.push(label);
  }
  const go = url => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const push = path => page.evaluate(path => history.pushState({ private: 'PRIVATE_STATE' }, '', path), path);
  await oneView(site + '/', () => go(site + '/?email=PRIVATE_EMAIL&' + campaignCanaries + '#PRIVATE_PROMPT'));
  await page.evaluate(() => { document.title = 'PRIVATE_TITLE'; document.cookie = 'test=PRIVATE_COOKIE; SameSite=Lax; Secure'; });
  await noGoogle('same-path query and fragment changes', () => push('/?q=PRIVATE_QUERY#PRIVATE_FRAGMENT'));
  await oneView(site + localizePath('/', 'zh'), () => push(localizePath('/', 'zh') + '?session=PRIVATE_SESSION#PRIVATE_FRAGMENT'));
  await oneView(site + '/', () => page.evaluate(() => history.back()));
  await noGoogle('workbench, private session, workspace and login SPA navigation', async () => {
    await push(localizePath('/app', 'zh') + '?q=PRIVATE_QUERY');
    await push('/app/session/PRIVATE_SESSION?q=PRIVATE_PROMPT');
    await push('/app/workspace/PRIVATE_WORKSPACE#PRIVATE_FRAGMENT');
    await push('/login');
  });
  await oneView(site + '/', () => push('/'));
  // Hold the actual SDK request until two public visits and a subsequent private navigation complete.
  const rapidFrom = events.length;
  const scriptsBefore = googleRequests.filter(path => path === '/gtag/js').length;
  const gate = Promise.withResolvers();
  sdkGate = gate.promise;
  try {
    await push(localizePath('/', 'fr') + '?email=PRIVATE_EMAIL&' + campaignCanaries);
    await until(() => googleRequests.filter(path => path === '/gtag/js').length === scriptsBefore + 1, 'first slow SDK scheduled');
    const pendingFrame = page.frames().find(frame => new URL(frame.url() || 'about:blank').pathname === '/api/site-analytics/frame'
      && new URL(frame.url()).searchParams.get('path') === localizePath('/', 'fr'));
    assert.ok(pendingFrame, 'the rendered public French view has its own measurement document');
    const blocked = await pendingFrame.evaluate(async () => {
      const diagnostics = 'https://www.googletagmanager.com/a';
      const directives = new Set();
      const finished = Promise.withResolvers();
      const timer = setTimeout(() => finished.reject(new Error('missing CSP violation for Google diagnostics')), 5000);
      function record(event) {
        if (event.blockedURI !== diagnostics && event.blockedURI !== new URL(diagnostics).origin) return;
        directives.add(event.effectiveDirective);
        if (directives.size === 3) finished.resolve();
      }
      addEventListener('securitypolicyviolation', record);
      try {
        void fetch(diagnostics).catch(() => {});
        new Image().src = diagnostics;
        const script = document.createElement('script');
        script.src = diagnostics;
        document.head.append(script);
        await finished.promise;
        return [...directives].sort();
      } finally {
        clearTimeout(timer);
        removeEventListener('securitypolicyviolation', record);
      }
    });
    assert.deepEqual(blocked, ['connect-src', 'img-src', 'script-src-elem'], 'the browser blocks Google diagnostics before network access');
    report.checks.push('CSP blocks Google diagnostics over fetch, image and script before network access');
    await push(localizePath('/', 'ja') + '#PRIVATE_FRAGMENT');
    await until(() => googleRequests.filter(path => path === '/gtag/js').length === scriptsBefore + 2, 'second slow SDK scheduled');
    await push('/app/session/PRIVATE_SESSION');
  } finally { sdkGate = undefined; gate.resolve(); }
  await until(() => events.length >= rapidFrom + 2, 'both previously visited public pages finish measuring');
  await sleep(450);
  assert.deepEqual(events.slice(rapidFrom).sort(), [site + localizePath('/', 'fr'), site + localizePath('/', 'ja')].sort());
  report.pageViews.push(...events.slice(rapidFrom));
  report.checks.push('rapid public to public to private navigation with the tag held in flight');
  await oneView(docs + '/guide', () => go(docs + '/guide?token=PRIVATE_KEY#PRIVATE_FRAGMENT'));
  assert.equal(await page.$eval('main h1', h => h.textContent), 'Published fixture guide');
  assert.equal(await page.$('script[type="module"][src]'), null, 'SSR article has no private application bundle');
  await noGoogle('unpublished translation and unknown document', async () => {
    assert.equal((await go(docs + localizePath('/guide', 'zh'))).status(), 404);
    assert.equal((await go(docs + '/not-published')).status(), 404);
  });
  await noGoogle('direct anonymous workbench visit and refresh', async () => {
    const path = localizePath('/app', 'zh');
    const response = await go(site + path + '?key=PRIVATE_TOKEN#PRIVATE_FRAGMENT');
    assert.equal(response.status(), 200);
    assert.equal(new URL(page.url()).pathname, path);
    assert.equal((await page.reload({ waitUntil: 'domcontentloaded' })).status(), 200);
  });
  async function hostCall(method, params) {
    const response = await dispatch('/api/session-host', { method: 'POST', headers: adminHeaders(), body: JSON.stringify({ method, params }) });
    assert.equal(response.status, 200);
    const reply = await response.json(); assert.equal(reply.error, undefined); return reply.result;
  }
  const { workspace } = await hostCall('workspaceCreate', { title: 'PRIVATE_WORKSPACE', path: '/private-workspace' });
  const session = await hostCall('create', { title: 'PRIVATE_SESSION', workspaceId: workspace.workspaceId });
  privateValues.push(workspace.workspaceId, session.sessionId);
  const separator = cookie.indexOf('=');
  await page.browserContext().setCookie({ name: cookie.slice(0, separator), value: cookie.slice(separator + 1), domain: new URL(site).hostname, secure: true, httpOnly: true, sameSite: 'Lax' });
  await noGoogle('authenticated private session and workspace direct visits', async () => {
    for (const path of ['/app/session/' + session.sessionId, '/app/workspace/' + workspace.workspaceId]) {
      const response = await go(site + path + '?key=PRIVATE_TOKEN#PRIVATE_FRAGMENT');
      assert.equal(response.status(), 200); assert.equal(new URL(page.url()).pathname, path);
      assert.equal(await page.$('iframe[src^="/api/site-analytics/frame"]'), null);
    }
  });
  await page.browserContext().deleteMatchingCookies({ name: cookie.slice(0, separator), domain: new URL(site).hostname });
  await noGoogle('direct login document', () => go(site + '/login?next=PRIVATE_SESSION'));
  async function verifyOptOut(preference, origin, measurementId) {
    const hook = await page.evaluateOnNewDocument((preference, id) => {
      if (preference === 'global privacy control') Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
      if (preference === 'do not track') Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
      if (preference === 'Google opt-out') window['ga-disable-' + id] = true;
      if (preference === 'downstream consent denied') {
        window.dataLayer = [];
        function gtag() { window.dataLayer.push(arguments); }
        gtag('consent', 'default', { analytics_storage: 'denied' });
      }
    }, preference, measurementId);
    try { await noGoogle(preference + ' excludes Google on ' + origin, () => go(origin + '/')); }
    finally { await page.removeScriptToEvaluateOnNewDocument(hook.identifier); }
  }
  for (const preference of ['global privacy control', 'do not track', 'Google opt-out', 'downstream consent denied']) {
    await verifyOptOut(preference, site, id);
  }
  adminOrigin = staging;
  await worker.setBindings({ AUTH_BASE_URL: staging, SITE_DEPLOYMENT_ENVIRONMENT: 'staging' });
  await noGoogle('Staging stays off with production-only settings', () => go(staging + '/'));
  const stagingSettings = { enabled: true, stagingEnabled: true, measurementId: stagingId };
  await save(stagingSettings);
  await oneView(staging + '/', () => go(staging + '/?token=PRIVATE_TOKEN#PRIVATE_FRAGMENT'));
  await oneView(staging + localizePath('/', 'zh'), () => push(localizePath('/', 'zh') + '?prompt=PRIVATE_PROMPT'));
  await noGoogle('Staging workbench, private session and workspace navigation', async () => {
    await push('/app');
    await push('/app/session/' + session.sessionId);
    await push('/app/workspace/' + workspace.workspaceId);
  });
  await noGoogle('direct Staging login document', () => go(staging + '/login?next=PRIVATE_SESSION'));
  await verifyOptOut('global privacy control', staging, stagingId);
  await verifyOptOut('Google opt-out', staging, stagingId);
  await noGoogle('Staging rejects a different HTTPS hostname', () => go(site + '/'));
  await worker.setBindings({ SITE_DEPLOYMENT_ENVIRONMENT: 'preview' });
  await noGoogle('preview stays off even with Staging explicitly enabled', () => go(staging + '/'));
  await worker.setBindings({ SITE_DEPLOYMENT_ENVIRONMENT: 'staging' });
  await save({ ...stagingSettings, stagingEnabled: false });
  await noGoogle('fresh visit after disabling only the Staging switch', () => go(staging + '/'));
  adminOrigin = site;
  await worker.setBindings({ AUTH_BASE_URL: origins.local, SITE_DEPLOYMENT_ENVIRONMENT: 'production' });
  await noGoogle('localhost with enabled analytics', () => go(origins.local + '/'));
  await worker.setBindings({ AUTH_BASE_URL: site });
  await save({ enabled: false, measurementId: id });
  await noGoogle('fresh navigation after administrator disabled analytics', () => go(site + '/'));
  assert.deepEqual(errors, []);
  assert.equal(new Set(clientIds).size, events.length, 'no client identifier is reused across views');
  assert.ok((await page.browserContext().cookies()).every(item => !item.name.startsWith('_ga') && !item.name.startsWith('dshpv')), 'no Google cookie persists in the browser');
  await until(() => receipts.length === 1, 'Chromium must observe the first collection response even on a slow connection');
  assert.ok(receipts[0] >= 200 && receipts[0] < 300);
  assert.equal(loopbackPosts, loopbackCollector ? 1 : 0);
  report.passed = true;
  console.log(JSON.stringify(report, null, 2));
} finally {
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  try { await closeAcceptanceBrowser(browser); } finally { try { await origins?.stop(); } finally { await worker?.stop(); } }
}

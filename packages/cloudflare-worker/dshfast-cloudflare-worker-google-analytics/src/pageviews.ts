/** First-party navigation observes only exact public paths. The Google SDK lives in a dedicated public measurement document. */
import type { WorkerHandler } from '@dshfast/cloudflare-worker-http';
import type { SiteSettingsService } from '@dshfast/cloudflare-worker-site-config';
import { LOCALE_IDS, localizePath, splitLocalePath } from '../../../boot/dshfast-locale-path/src/index.ts';
import { hasPageLocale, isPublishedPage, isPublicPagePath, siteOriginForEnvironment, type PublicPage, type PublicPagesService } from '../../../boot/dshfast-public-pages/src/index.ts';
import { GOOGLE_MEASUREMENT_ID } from '../../../boot/dshfast-site-config/src/index.ts';
import type { SiteSettingsValues } from '../../../boot/dshfast-site-config/src/settings.ts';
import { resolvePageCopy } from '../../../boot/dshfast-site-seo/src/index.ts';

export const FRAME_PATH = '/api/site-analytics/frame';
type Pages = Pick<PublicPagesService, 'list' | 'resolve'>;

function pageViewEnvironment(env: unknown, origin: string): 'production' | 'staging' | undefined {
  if (origin === siteOriginForEnvironment(env, 'production')) return 'production';
  if (origin === siteOriginForEnvironment(env, 'staging')) return 'staging';
}

function measurementId(values: SiteSettingsValues, environment: 'production' | 'staging'): string | undefined {
  const google = values.analytics?.google;
  if (google?.enabled !== true || (environment === 'staging' && google.stagingEnabled !== true)) return undefined;
  return google.measurementId && GOOGLE_MEASUREMENT_ID.test(google.measurementId) ? google.measurementId : undefined;
}

function published(page: PublicPage): boolean {
  return (page.path === '/' || isPublicPagePath(page.path)) && isPublishedPage(page);
}

/** JSON embedded in inline script must never terminate its HTML raw-text element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</gu, '\\u003c');

/** Render after the public provider has substituted its document body, including pages without the application bundle. */
export async function pageViewScript(pages: Pages, env: unknown, origin: string, values: SiteSettingsValues): Promise<string> {
  const environment = pageViewEnvironment(env, origin);
  const id = environment && measurementId(values, environment);
  if (!id) return '';
  try {
    const paths = (await pages.list(env)).filter(published).flatMap(page =>
      (page.availableLocales ?? LOCALE_IDS).map(locale => localizePath(page.path, locale)));
    if (!paths.length) return '';
    return `<script data-dsh-public-page-views>
(() => {
  const paths = new Set(${scriptJson(paths)});
  let previous;
  const pending = new Map();
  function retire(source) {
    const view = pending.get(source);
    if (!view) return;
    clearTimeout(view.timer);
    view.frame.remove();
    pending.delete(source);
  }
  addEventListener('message', event => {
    if (event.origin === location.origin && event.data === 'dsh:page-view-complete') retire(event.source);
  });
  function optedOut() {
    if (window[${scriptJson('ga-disable-' + id)}] === true || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return true;
    // A downstream CMP can queue an explicit Google consent decision before this observer runs.
    let denied = false;
    for (const command of Array.isArray(window.dataLayer) ? window.dataLayer : []) {
      if (command?.[0] !== 'consent') continue;
      const state = command[2]?.analytics_storage;
      if (command[1] === 'default' && state === 'denied') denied = true;
      if (command[1] === 'update' && (state === 'denied' || state === 'granted')) denied = state === 'denied';
    }
    return denied;
  }
  function observe() {
    if (optedOut()) {
      previous = undefined;
      for (const source of pending.keys()) retire(source);
      return;
    }
    const path = location.pathname;
    if (previous === path) return;
    previous = path;
    if (!paths.has(path)) return;
    const frame = document.createElement('iframe');
    // Keep a real, non-interactive viewport. display:none produces a zero-size document that
    // Enhanced Measurement can classify as fully scrolled before a visitor does anything.
    frame.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.referrerPolicy = 'no-referrer';
    frame.credentialless = true;
    frame.src = ${scriptJson(FRAME_PATH + '?path=')} + encodeURIComponent(path);
    document.body.append(frame);
    // Rapid navigation must not cancel a previously observed public view while its SDK is loading.
    const source = frame.contentWindow;
    pending.set(source, { frame, timer: setTimeout(() => retire(source), 30000) });
  }
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];
    history[method] = function (...args) {
      const result = Reflect.apply(original, this, args);
      observe();
      return result;
    };
  }
  addEventListener('popstate', observe);
  addEventListener('pageshow', event => { if (event.persisted) previous = undefined; observe(); });
  observe();
})();
</script>`;
  } catch { return ''; } // Registry failure must never block the product or enable speculative collection.
}

// Only the official browser tag and GA4's collection endpoint need network access.
// Tag Manager may also try to send its own diagnostics; the frame must block those.
const collectionTargets = [
  'https://www.google-analytics.com/g/collect',
  'https://region1.google-analytics.com/g/collect',
  'https://region1.analytics.google.com/g/collect',
].join(' ');

const frameHeaders = {
  'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff', 'content-type': 'text/html; charset=utf-8',
  'content-security-policy': [
    "sandbox allow-scripts allow-same-origin", "default-src 'none'", "frame-ancestors 'self'", "base-uri 'none'", "form-action 'none'",
    "script-src 'unsafe-inline' https://www.googletagmanager.com/gtag/js",
    `connect-src ${collectionTargets}`, `img-src ${collectionTargets}`,
  ].join('; '),
};
function empty(status: number): Response { return new Response(null, { status, headers: frameHeaders }); }

export function createPageViewFrame(settings: SiteSettingsService, pages: Pages): WorkerHandler {
  return async (request, env) => {
    const url = new URL(request.url);
    if (url.pathname !== FRAME_PATH) return undefined;
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...frameHeaders, allow: 'GET' } });
    if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return empty(404);
    const environment = pageViewEnvironment(env, url.origin);
    if (!environment || request.headers.get('sec-fetch-dest') !== 'iframe'
      || request.headers.get('sec-fetch-site') === 'cross-site') return empty(404);
    const path = url.searchParams.get('path');
    if (!path || path.length > 520 || /[?#\\%\s]/u.test(path) || url.search !== '?path=' + encodeURIComponent(path)) return empty(404);
    const route = splitLocalePath(path);
    if (route.canonicalPath !== path || (route.path !== '/' && !isPublicPagePath(route.path))) return empty(404);
    try {
      const page = await pages.resolve(env, route.path, route.locale);
      if (!page || page.path !== route.path || !published(page) || !hasPageLocale(page, route.locale)) return empty(404);
      const { values } = await settings.read(env);
      const id = measurementId(values, environment);
      if (!id) return empty(404);
      const fields = { page_location: url.origin + path, page_title: resolvePageCopy(values.seo, page.path, route.locale, page.copy).title, page_referrer: '' };
      const body = `<!doctype html><html><head><meta name="referrer" content="no-referrer"><title></title>
<script>
window.dataLayer = [];
function gtag() { dataLayer.push(arguments); }
gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
const page = ${scriptJson(fields)};
// Use a fresh measurement identifier for every view. Browsers supporting credentialless frames
// isolate the cookie jar; scope the tag's own cookies tightly for other browsers.
const options = { ...page, client_id: crypto.randomUUID(), send_page_view: false,
  cookie_domain: 'none', cookie_path: ${scriptJson(FRAME_PATH)}, cookie_prefix: 'dshpv', cookie_flags: 'SameSite=Lax;Secure', cookie_expires: 1, cookie_update: false,
  allow_google_signals: false, allow_ad_personalization_signals: false };
// Enhanced Measurement can initialize destinations before the stream-specific config is processed.
gtag('set', options);
gtag('js', new Date());
gtag('config', ${scriptJson(id)}, options);
// The SDK event callback only acknowledges queuing. Keep the frame alive until the
// browser finishes the collection request, including slow responses and beacons.
if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('resource')) {
  const observer = new PerformanceObserver(list => {
    if (list.getEntries().some(entry => new URL(entry.name).pathname === '/g/collect')) {
      observer.disconnect();
      parent.postMessage('dsh:page-view-complete', ${scriptJson(url.origin)});
    }
  });
  observer.observe({ type: 'resource', buffered: true });
}
gtag('event', 'page_view', { ...page, send_to: ${scriptJson(id)} });
</script><script async crossorigin="anonymous" referrerpolicy="no-referrer" src="https://www.googletagmanager.com/gtag/js?id=${id}"></script></head><body><!-- The hidden frame is never scrolled. Give it intrinsic height so GA does not interpret an empty viewport as a completed scroll. --><svg aria-hidden="true" width="1" height="1000"></svg></body></html>`;
      return new Response(body, { headers: frameHeaders });
    } catch { return empty(503); }
  };
}

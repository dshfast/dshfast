/** One downstream SSR document using the production public registry, SEO and analytics plugins. */
import { createPublicPages } from '../../../../packages/cloudflare-worker/dshfast-cloudflare-worker-public-pages/src/index.ts';
import { apply as installSeo } from '../../../../packages/cloudflare-worker/dshfast-cloudflare-worker-seo/src/index.ts';
import { createPageViewFrame, pageViewScript } from '../../../../packages/cloudflare-worker/dshfast-cloudflare-worker-google-analytics/src/pageviews.ts';

export function publishedProvider({ bindings, readSettings, shell }) {
  const pages = createPublicPages();
  pages.register('cloudflare:worker:acceptance-documents', {
    list: () => [{
      path: '/guide', access: 'public', status: 'published', publishedAt: '2020-01-01',
      availableLocales: ['en'], indexable: false, copy: { en: { title: 'Published fixture guide' } },
    }],
    renderBody: () => '<main><h1>Published fixture guide</h1><a href="/">Home</a></main>',
  });
  const settings = { read: readSettings };
  const services = { publicPages: pages, siteSettings: settings, siteAnalytics: { pageViewScript: (env, origin, values) => pageViewScript(pages, env, origin, values) } };
  let render;
  installSeo({ ...services, get: name => services[name], effect: callback => callback(), http: { use(handler) { render = handler; } } });
  const env = { ...bindings, ASSETS: { fetch: () => new Response(shell, { headers: { 'content-type': 'text/html' } }) } };
  const frame = createPageViewFrame(settings, pages);
  return async request => await frame(request, env) ?? await render(request, env) ?? new Response(null, { status: 404 });
}

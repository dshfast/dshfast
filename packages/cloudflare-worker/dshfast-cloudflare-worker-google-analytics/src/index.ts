/** Public browser page views and independently configured server-confirmed conversions. */
import type { Context } from '@deepseek-ai/cordis';
import type {} from '@dshfast/cloudflare-worker-site-config';
import type {} from '@dshfast/cloudflare-worker-auth';
import type {} from '@dshfast/cloudflare-worker-public-pages';
import { createConversionAnalytics } from './conversions.ts';
import { createConversionSummaryHandler } from './summary.ts';
import { createPageViewFrame, pageViewScript } from './pageviews.ts';
export { createConversionAnalytics } from './conversions.ts';
export type { ConversionAnalyticsService, ConversionEvent, ConversionName, ConversionOutcome, ConversionSummary } from './conversions.ts';

export const name = '@dshfast/cloudflare-worker-google-analytics';
export const inject = ['http', 'siteSettings', 'publicPages'];
export const Config = undefined;

export function apply(ctx: Context): void {
  const conversions = createConversionAnalytics(ctx.siteSettings);
  ctx.provide('siteAnalytics', {
    ...conversions,
    ready(env: unknown) { return Boolean((env as { GOOGLE_ANALYTICS_API_SECRET?: string } | undefined)?.GOOGLE_ANALYTICS_API_SECRET?.trim()); },
    pageViewScript: (env, origin, values) => pageViewScript(ctx.publicPages, env, origin, values),
  });
  ctx.effect(() => ctx.http.use(createPageViewFrame(ctx.siteSettings, ctx.publicPages), 30), 'dshfast: isolated public page measurement');
  ctx.inject(['auth'], scope => scope.effect(() => scope.http.use(createConversionSummaryHandler(scope.auth, conversions), 30), 'dshfast: administrator conversion summary'));
}

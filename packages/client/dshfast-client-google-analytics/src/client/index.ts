import { z } from 'zod';
import type { Context } from '@deepseek-ai/cordis';
import type {} from '@dshfast/client-site-config/client';
import type {} from '@deepseek-ai/dsh-client-locale/client';
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client';
import { ConversionConsent } from './consent.ts';
import { ConsentRow, NS, consentLocales } from './ConsentRow.tsx';
export const name = '@dshfast/client-google-analytics';
export const Config = z.object({}).default({});
export const inject = ['siteConfig'];
export function apply(ctx: Context): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const consent = new ConversionConsent(() => new URL(window.location.href));
  ctx.provide('siteAnalyticsConsent', consent);
  ctx.effect(() => {
    const update = () => consent.configure(ctx.siteConfig.getSnapshot().config.analytics);
    update(); const unsubscribe = ctx.siteConfig.subscribe(update); const unmount = consent.mount();
    return () => { unsubscribe(); unmount(); };
  }, 'dshfast: explicit analytics consent');
  ctx.inject(['slots', 'locale'], scope => {
    scope.effect(() => scope.locale.register(NS, consentLocales));
    scope.slots.inject('settings.general.item', () => scope.slots.register({ name: 'settings.general.item', id: 'dshfast.analytics-consent', order: 90, locale: NS,
      inject: () => ({ hooks: { consent }, setConsent: consent.setConsent }),
    }, ConsentRow));
  });
}

declare module '@deepseek-ai/cordis' { interface Context { siteAnalyticsConsent: ConversionConsent } }

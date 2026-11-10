import { useSyncExternalStore } from 'react'
import type { SiteConfigService } from './service.ts'

const noopSubscribe = () => () => {}

/** The public login document has no application plugins; its Worker-rendered name is authoritative. */
export function documentSiteName(): string | undefined {
  return typeof document === 'undefined' ? undefined
    : document.head.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content.trim() || undefined
}

/** Keep open application surfaces in sync after a site edit; raw HTML fixtures may have no brand. */
export function useSiteName(service?: SiteConfigService): string | undefined {
  return useSyncExternalStore(service?.subscribe ?? noopSubscribe,
    () => service?.getSnapshot().publishedBrandName ?? documentSiteName(), documentSiteName)
}

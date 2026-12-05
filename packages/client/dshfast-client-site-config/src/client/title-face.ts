/** Host display names for registered UI dictionaries and public site titles. */
import type { LocaleFace, Translate } from '@deepseek-ai/dsh-client-ui-slots';
import type { SiteConfigService } from './service.ts';

// Only official UI templates use this spelling rule. Run before interpolation
// so user-provided text, session names and configured site titles stay intact.
const displayNameKeys = new Map<string, readonly string[]>([
  ['actionCards', ['settings.description']],
  ['chat', ['message.failure.interrupted']],
  ['conversation', ['error.sessionInUse']],
  ['creationRecommendations', ['restart-required']],
  ['pluginRecommendations', ['version-error', 'restart-required']],
  ['sidebarBrowser', ['error.application-origin']],
]);

export function localizeDshName(namespace: string, entries: Record<string, string>): Record<string, string> {
  const keys = displayNameKeys.get(namespace);
  if (!keys) return entries;
  let result = entries;
  for (const key of keys) {
    const value = entries[key];
    if (value === undefined) continue;
    const label = value.replace(/(?<![A-Za-z0-9_])DSH(?![A-Za-z0-9_])/g, 'dsh');
    if (label === value) continue;
    if (result === entries) result = { ...entries };
    result[key] = label;
  }
  return result;
}

interface ActiveLocaleFace extends LocaleFace {
  getSnapshot(): { readonly revision: number; readonly active: string };
}

/** Preserve every official translation except the common product-title fallback. */
export function createSiteTitleLocaleFace(
  locale: ActiveLocaleFace,
  siteConfig: Pick<SiteConfigService, 'getSnapshot' | 'subscribe'>,
): LocaleFace & { dispose(): void } {
  const readTitle = (): string | undefined => {
    const { config } = siteConfig.getSnapshot();
    if (config.documentTitles === undefined) return undefined;
    const titles: Readonly<Record<string, string | undefined>> = config.documentTitles;
    return titles[locale.getSnapshot().active] ?? titles.en ?? config.brand.name;
  };
  let localeRevision = locale.getSnapshot().revision;
  let title = readTitle();
  let snapshot: { readonly revision: number } = Object.freeze({ revision: 0 });
  let disposed = false;
  const listeners = new Set<() => void>();
  const common = locale.bind('common');
  const translateCommon: Translate = (key, params) =>
    key === 'brand.localBuild' && title !== undefined ? title : common(key, params);
  const sync = (): void => {
    if (disposed) return;
    const nextRevision = locale.getSnapshot().revision;
    const nextTitle = readTitle();
    if (nextRevision === localeRevision && nextTitle === title) return;
    localeRevision = nextRevision;
    title = nextTitle;
    snapshot = Object.freeze({ revision: snapshot.revision + 1 });
    for (const listener of [...listeners]) listener();
  };
  const stopLocale = locale.subscribe(sync);
  const stopSiteConfig = siteConfig.subscribe(sync);
  return {
    bind: namespace => namespace === 'common' ? translateCommon : locale.bind(namespace),
    getSnapshot: () => snapshot,
    subscribe: listener => {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopLocale();
      stopSiteConfig();
      listeners.clear();
    },
  };
}

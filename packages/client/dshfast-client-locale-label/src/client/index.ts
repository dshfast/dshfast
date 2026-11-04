/** Derived from the MIT-licensed DeepSeek Harness locale entry. See dshfast.forkOf. */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { COMMON_NS, SETTINGS_NS, LocaleRuntime, type LanguageRowInjected, type LocaleSettings } from '@deepseek-ai/dsh-client-locale/client'
import { parseLocaleBootstrap, type LocaleBootstrap, type LocaleBridge } from '@deepseek-ai/dsh-client-locale/src/client/bootstrap.ts'
import { LanguageRow } from '@deepseek-ai/dsh-client-locale/src/client/LanguageRow.tsx'
import { createLanguageRowStore } from '@deepseek-ai/dsh-client-locale/src/client/settings-store.ts'
import { LOCALE_SETTINGS_NAMESPACE } from '@deepseek-ai/dsh-client-locale'
import { en, ja, es, fr, de, ru, pt, zh } from '@deepseek-ai/dsh-client-locale/src/locales/index.ts'
import { en as settingsEn, ja as settingsJa, es as settingsEs, fr as settingsFr, de as settingsDe, ru as settingsRu, pt as settingsPt, zh as settingsZh } from '@deepseek-ai/dsh-client-locale/src/locales/settings.ts'
import type { BoundActions } from '@deepseek-ai/dsh-client-ui-slots'
import { z } from 'zod'

export const Config = z.object({}).default({})
export const name = '@dshfast/client-locale-label'

/** Required services: slot registration plus the settings transport. */
export const inject = ['slots', 'remote', 'configForms']

/**
 * Client plugin body: provide the locale service with base dictionaries and
 * register the feature-owned Language preference row into the General
 * section's item slot (a feature owns its settings surface).
 * @param ctx - client cordis context.
 * @returns resolves after native language initialization and plugin registration.
 */
export async function apply(ctx: ClientContext): Promise<void> {
  const bridge = (globalThis as { __DSH_LOCALE__?: LocaleBridge }).__DSH_LOCALE__
  let bootstrap: LocaleBootstrap | undefined
  if (bridge !== undefined) {
    let value: unknown
    try {
      value = await bridge.read()
    } catch (error) {
      if (ctx.fiber.uid === null) return
      throw error
    }
    if (ctx.fiber.uid === null) return
    bootstrap = parseLocaleBootstrap(value)
  }
  const host = ctx.configForms.get<LocaleSettings>(LOCALE_SETTINGS_NAMESPACE)
  const locale = new LocaleRuntime(ctx, host, bootstrap)
  for (const [id, label] of [['ja', '日本語'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['ru', 'Русский'], ['pt', 'Português']] as const) {
    ctx.effect(() => locale.addLanguage({ id, label, fallback: 'en' }), `locale: ${id} language`)
  }
  ctx.effect(() => locale.register(COMMON_NS, { zh, en, ja, es, fr, de, ru, pt }), 'locale: common dictionaries')
  ctx.effect(() => locale.register(SETTINGS_NS, { zh: settingsZh, en: settingsEn, ja: settingsJa, es: settingsEs, fr: settingsFr, de: settingsDe, ru: settingsRu, pt: settingsPt }), 'locale: settings dictionaries')
  ctx.provide('locale', locale)
  if (bridge !== undefined) {
    ctx.on('locale/change', (snapshot) => { bridge.onChange(snapshot.active) })
    bridge.onChange(locale.getSnapshot().active)
  }
  // The service IS the LocaleFace (bind + getSnapshot/subscribe): install it
  // so the render machinery can synthesize the `t` standard seat.
  ctx.slots.installLocale(locale)

  const store = createLanguageRowStore()
  let bound: BoundActions<typeof store> | undefined
  const sync = (): void => {
    const snapshot = locale.getSnapshot()
    if (typeof document !== 'undefined' && document.documentElement.lang !== snapshot.active) {
      document.documentElement.lang = snapshot.active
    }
    bound?.sync(
      snapshot.active,
      snapshot.locales.map(l => ({ id: l.id, label: l.label })),
      snapshot.revision,
    )
  }
  ctx.effect(() => locale.subscribe(sync), 'locale: language row and document synchronization')
  // The served markup declares one language; the resolved locale may differ
  // (browser detection, or a stored preference adopted after activation), so
  // state it once at activation rather than waiting for the first change.
  sync()
  const injected = (actions: BoundActions<typeof store>): LanguageRowInjected => {
    bound = actions
    // Re-sync from the getter so no event is lost between registration and
    // first render (the store's revision guard drops stale duplicates).
    sync()
    return {
      setLocale: (id) => { locale.setLocale(id) },
    }
  }
  ctx.slots.inject('settings.general.item', () => ctx.slots.register({
    name: 'settings.general.item',
    id: 'language',
    order: 0,
    store,
    locale: SETTINGS_NS,
    inject: injected,
  }, LanguageRow))
}

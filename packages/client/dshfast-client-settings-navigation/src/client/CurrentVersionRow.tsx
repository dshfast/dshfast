/** Installed release version in General Settings, with hidden 5-click unlock in Desktop. */
import { useCallback, useState } from 'react'
import { useSiteName } from '@dshfast/client-site-config/brand-name'
import type { SiteConfigService } from '@dshfast/client-site-config/client'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DesktopChannelSource } from './desktop-channel-source.ts'
import css from './CurrentVersionRow.module.css'

const UNLOCK_CLICKS_REQUIRED = 5

/** Channel observation and optional Desktop unlock action injected into CurrentVersionRow. */
export interface CurrentVersionRowInjected {
  hooks: { channel: DesktopChannelSource['store'] }
  unlock?: () => Promise<void>
  siteConfig?: SiteConfigService
}

/** Props for CurrentVersionRow in Web (inactive channel store, no unlock) and Desktop (live channel store + unlock). */
export type CurrentVersionRowProps =
  PropsRuntime<'settings.general.group.updates.item'> &
  PropsLocale<'settings'> &
  InjectFace<CurrentVersionRowInjected>

/**
 * Render the version embedded by the client build; clicking 5 times in Desktop opens the unlock confirmation.
 * @param props - runtime share, localized copy, and channel observation with optional Desktop unlock controls.
 * @returns the current release label and confirmation modal, or nothing when build metadata is absent.
 */
export function CurrentVersionRow({ t, useChannel, unlock, siteConfig }: CurrentVersionRowProps) {
  const brand = useSiteName(siteConfig)
  const snapshot = useChannel(value => value)
  const [clicks, setClicks] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const dismiss = useCallback((): void => { setConfirming(false) }, [])
  const confirmUnlock = useCallback((): void => {
    setConfirming(false)
    /* v8 ignore next -- the confirmation renders only behind a channel state that carries the injected unlock */
    if (unlock === undefined) return
    void unlock()
  }, [unlock])
  const version = process.env.DSH_CLIENT_VERSION
  const upstream = process.env.DSH_CLIENT_UPSTREAM_VERSION
  const repository = process.env.DSH_CLIENT_UPSTREAM_REPOSITORY
  const release = process.env.DSH_CLIENT_UPSTREAM_RELEASE_URL
  if (version === undefined) return null
  const state = snapshot.state
  const canUnlock = unlock !== undefined
    && state !== undefined
    && !state.unlocked
    && !state.changing
    && state.error === undefined
    && snapshot.pending === undefined
    && !snapshot.failed
  return (
    <>
      <div
        className={css.row}
        onClick={canUnlock ? () => {
          const next = clicks + 1
          if (next >= UNLOCK_CLICKS_REQUIRED) {
            setClicks(0)
            setConfirming(true)
          } else {
            setClicks(next)
          }
        } : undefined}
      >
        {t('general.currentVersion', { brand: brand ? brand + ' ' : '', version })}
        {upstream === undefined || repository === undefined || release === undefined ? null : <span className={css.upstream}>
          {t('general.upstreamLabel')}
          <a className={css.link} href={repository} target="_blank" rel="noopener noreferrer">DeepSeek Harness</a>
          {t('general.upstreamSeparator')}
          <a className={css.link} href={release} target="_blank" rel="noopener noreferrer">{upstream}</a>
        </span>}
      </div>
      {canUnlock && (
        <Modal
          open={confirming}
          tone="warning"
          title={t('desktop.channel.unlock.title')}
          description={t('desktop.channel.unlock.description')}
          closeLabel={t('close')}
          onClose={dismiss}
          backdropBlur={false}
          footer={(
            <>
              <Button variant="outline" data-modal-autofocus onClick={dismiss}>
                {t('desktop.channel.unlock.cancel')}
              </Button>
              <Button
                variant="primary"
                onClick={confirmUnlock}
              >
                {t('desktop.channel.unlock.confirm')}
              </Button>
            </>
          )}
        />
      )}
    </>
  )
}

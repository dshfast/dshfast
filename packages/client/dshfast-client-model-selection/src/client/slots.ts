/** Composer model selection injection and inline label extension. */
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ModelSelection } from '@deepseek-ai/dsh-api-remotes/client'
import type { ModelCatalogModel, ModelProviderGroup } from '@deepseek-ai/dsh-api-settings-controller/types'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ModelDirectoryState } from './directory.ts'

/** Owner context exposed to the optional inline model label extension. */
export interface ModelLabelOwner {
  /** Provider owning the model row or active trigger value. */
  provider: { id: string; name: string }
  /** Catalog model metadata, without secrets or raw endpoint data. */
  model: ModelCatalogModel
  /** Which surface is rendering the label. */
  placement: 'trigger' | 'menu' | 'option'
  /** Whether this model is the Session's current selection. */
  selected: boolean
}

/** Data identifying a keyed contribution displayed as a detail pane of the model menu. */
export interface ModelMenuPaneRef {
  /** Registration key in conversation.input.model.pane; also marks its root button's data-model-menu-pane. */
  key: string
  /** Localized accessible name of the detail pane. */
  title: string
}

/** Selection state and feedback shared by menu option entries and detail panes. */
export interface ModelMenuControls {
  /** Whether the composer refuses changes, including while a model selection is saving. */
  locked: boolean
  /** Close the menu and focus its trigger synchronously before opening another overlay. */
  dismiss: () => void
  /** Report a failed selection through the menu owner's persistent toast. */
  reportFailure: (message: string) => void
}

/** Root-menu controls for opening plugin-owned settings panes. */
export type ModelMenuOptions = ModelMenuControls & {
  /**
   * Open pane.key in conversation.input.model.pane with pane.title as its localized accessible name.
   * The root button's data-model-menu-pane must match pane.key for focus return.
   */
  openPane: (pane: ModelMenuPaneRef) => void
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /**
     * Session options appended after model and reasoning controls in the root menu.
     * Render each interactive entry as a `button` with role `menuitem`, `menuitemradio`, or `switch`:
     * Arrow keys and Tab reach only those rows.
     */
    'conversation.input.model.options': {
      kind: 'list'
      scope: 'session'
      owner: ModelMenuOptions
    }
    /**
     * Plugin-owned content displayed as a model-menu detail pane.
     * The pane places its own initial focus, for example with `autoFocus`; without one,
     * focus stays on the menu surface, where Escape and Shift+Tab still return to the root menu.
     */
    'conversation.input.model.pane': {
      kind: 'keyed'
      scope: 'session'
      owner: ModelMenuControls
    }
    /**
     * Non-interactive inline model label; selection controls remain owner-managed.
     */
    'conversation.input.model.label': {
      kind: 'single'
      scope: 'session'
      owner: ModelLabelOwner
      inline: true
    }
  }
}

/**
 * Injected face delivered to {@link ModelSelect} via the named seat's
 * `inject: (sessionId) => ...` callback.
 */
export interface ModelSelectInjected {
  /** Subagent sessions expose no user-selectable model control. */
  available: boolean
  /** The per-session shared directory store (subscribed via uSES). */
  directory: SnapshotStore<ModelDirectoryState>
  /** Trigger an explicit catalog load (first open, or Retry). */
  load: () => void
  /** Resolve localized model badge text through the active language's fallback chain. */
  resolveText: (text: NonNullable<ModelProviderGroup['models'][number]['badge']>['text']) => string
  /** Submit a complete selection through the shared directory; settles with the Remote outcome. */
  select: (selection: ModelSelection) => Promise<RemoteResult<void> | undefined>
}

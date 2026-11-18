# P13 settings audit against the upstream source

[中文](dshfast-P13-settings-alignment-audit.zh.md) | English

This document describes the implementation before the rename. Package names and source paths use the current spelling. Deployment IDs, test results and hashes refer to the builds checked at the time.

- Auditor: Architect, 2026-11-14. This was a read-only source review.
- Scope: the product owner's 2026-11-14 17:49 request and the official reuse rules in AGENTS.md.
- Baseline: the DshFast working tree and `.submodules/deepseek-harness` at `dsh-v0.2.2-rc.1` (`66491b05e3`). File and line references describe that historical baseline.

## Findings

The shell, General rows, account card, Plugins view and Presets view render upstream components. The three custom elements are the read-only Models view, four disabled guest account controls and the More menu. Two authorization checks explain why the upstream registrations cannot supply the guest UI: `settings/describe` gates the shell, while `account/watch` gates the account entry and section. Keep both checks in place.

The review identified two code issues. `ModelAccessCard.tsx` has no callers, and the launcher imports `SettingsPanel` through a source path although the fork exports it. Existing metadata documents the principal navigation, version-row and disabled-state differences. The guest account panel adds four controls that do not exist upstream. Removing these requires a product decision because the existing deviation had been approved.

## Upstream component map

`ui-settings-general/src/client/index.ts:191-194` registers `SettingsRoot` into `sidebar.settings` inside `ctx.remoteAccess.whenAccess('settings/describe', …)`. Slot declarations include `settings.section`, `settings.general.item` and `settings.launcher` from line 225. Lines 249–258 register General with order 0. The 800×800 dialog, 188 px left column, `role="dialog"` and `useModalLayer` are defined in `SettingsRoot.module.css:84-106` and `SettingsRoot.tsx:57-110`.

| Section | Package and registration | Order | Additional requirements |
| --- | --- | --- | --- |
| Account | `ui-settings-account`, `index.ts:333,336-341` | −10 | `account/watch` and `credential-stored`. The section is absent while signed out. |
| General | `ui-settings-general`, `index.ts:249-258` | 0 | Inherits the shell's `settings/describe` check. |
| Models | `ui-settings-models`, `index.ts:136-141` | 10 | Registration is independent of data. Reads require `remote.llm/credentials/settings` (lines 67–70). |
| Built-in plugins | `ui-settings-plugins`, `index.ts:76-83` | 15 | Uses the `settings.plugins.tab` slot. |
| Agent presets | `ui-agent-preset`, `index.ts:283-289` | 20 | Data comes from `remote.agentPresets/settings`. |

| Order | General row | Upstream component and registration | Data source |
| --- | --- | --- | --- |
| −20 | permission | `PermissionRow`, `ui-permission-presets/src/client/index.ts:170` | `remote.permissions` Host policy |
| 0 | language | `LanguageRow`, `locale/src/client/index.ts:623-629` | `configForms('locale')` |
| 10 | appearance | `AppearanceRow`, `ui-theme/src/client/index.ts:621-629` | `configForms('ui-theme')` |
| 11 | font-size | `FontSettingsGroup`, same file, lines 631–643 | Same theme form |
| 12 | transcript-view | `TranscriptViewRow`, `ui-chat/src/client/apply.ts:193-196` | `configForms('ui-chat')` and presentation policy |
| 15 | developer-tools | `DeveloperToolsRow`, `ui-settings-general/src/client/index.ts:84` | `configForms.developerTools` in `ui-settings` |
| 16 | shortcuts | `ShortcutsRow`, `ui-shortcuts/src/client/index.ts:43-47` | `ctx.shortcuts` and local storage `dsh.keybindings.v1` |
| 17 | link-opening | `LinkOpeningRow`, `ui-chat/src/client/apply.ts:155-159` | `configForms('ui-chat')` |
| 20 | composer-enter | `EnterBehaviorRow`, `ui-conversation/src/client/apply.ts:199-207` | `configForms('ui-conversation')` |
| 30 | performance-usage | `PerformanceUsageRow`, `ui-chat/src/client/apply.ts:182-191` | Presentation policy |
| 90 | session-log | `UploadRow`, `ui-settings-session-log/src/client/index.ts:37` | Account upload service |
| 100 | current-version | `CurrentVersionRow`, `ui-settings-general/src/client/index.ts:100` | Local build version |

## Guest shell and the navigation fork

`packages/client/dshfast-client-account-launcher/src/client/AnonymousSettingsPanel.tsx:15` renders the upstream `SettingsPanel` exported by the existing navigation fork. Lines 287–294 route the five sections and lines 257–279 provide the twelve General rows. The launcher supplies rows and `renderSlot` because guest access does not register the upstream shell. Launcher gap 5 describes this difference. No additional fork is needed.

| Change in `packages/client/dshfast-client-settings-navigation` | Location | Status at the reviewed baseline |
| --- | --- | --- |
| Project navigation through the winning `entriesOfSlot` entry | `src/client/index.ts` | Recorded in `reuse.gaps` as the original fork rationale. |
| Export `SettingsPanel` and `SettingsPanelProps` | `index.ts:38`, `SettingsRoot.tsx:14` | Absent upstream; recorded in gap 4. |
| Add `disabled` and `disabledReason` to navigation cells | `sectionNavState` in `SettingsRoot.tsx` and `src/client/panel-rows.ts` | Upstream lacks this state; covered by gap 4 and the launcher deviation. |
| Add model-routing card and inject `modelAccess` | `src/client/ModelAccessCard.tsx`, its CSS and locale key | Repository-wide search found no users of the card or injection. |
| Append the upstream version | `src/client/CurrentVersionRow.tsx` | Recorded in gaps 2 and 3. |
| Wrap the Loader entry | `src/client/entry.ts` | Standard adapter used across product packages. |

The launcher imports `@dshfast/client-settings-navigation/src/client/SettingsRoot.tsx` directly. The fork's `./client` entry already exports `SettingsPanel` through `entry.ts` and `index.ts`.

## Guest rows and sections

Six rows require their own data wiring because the upstream registration follows `settings/describe`. Their components, styles and strings remain upstream. Gaps 3 and 4 cover the arrangement.

| Row | Guest wiring |
| --- | --- |
| transcript-view | Store/policy instances and `configForms('ui-chat')` |
| developer-tools | `ctx.configForms.developerTools` |
| shortcuts | `ShortcutsRow` from `Reference.tsx`, `ctx.shortcuts` and the registered `shell.overlay` store |
| link-opening | Store and `configForms('ui-chat')` |
| composer-enter | `submissionPolicy` and `configForms('ui-conversation')` |
| performance-usage | `performancePolicy` |

Permission and session-log use upstream components inside a disabled fieldset (`AnonymousSettingsPanel.tsx:223-243`), following the pattern in `UnavailableBillingSection` from `dshfast-client-account-availability`.

| Area | Rendered behavior and source | Reuse decision |
| --- | --- | --- |
| Account | `AnonymousAccountSection.tsx:12,15` renders the upstream `AccountSection` and CSS. Upstream lines 149–160 return a heading, explanation and login button. Guest balance, subscription, usage and top-up at lines 56–66 have no upstream equivalent. | Direct reuse of the login card. The extra disabled controls are tracked in launcher gap 8 and its approved deviation. |
| Models | The upstream page requires live credential and provider reads and exposes no standalone read-only component. The guest view uses the official `Tag` at `AnonymousModelsSection.tsx:12` and the locally exported `buildFallbackModelCatalog` from the session adapter. | Minimal product view, recorded in launcher gap 9. A declaration alone cannot establish provider availability. |
| Plugins | `AnonymousPluginsSection.tsx:16,32` renders upstream `PluginInventorySettingsTab`. Guest `list` uses a read-only adapter. Lines 58–65 supply `clientSync` and `retryClient` stubs. | Preserve the component; document the stub contracts and verify that they create no dead retry button. |
| Presets | `AnonymousPresetsSection.tsx:14` renders `AgentPresetSection` from `@dshfast/client-agent-preset/client` and supplies the read-only roster. | Reuse the existing fork. Its exported store factory must still match the upstream read-only presentation in browser fixtures. |
| More | `AnonymousLauncher.tsx` and `items.ts:1-26` supply three menu rows. Upstream guards `AccountMenu` with `account/watch` at `ui-settings-account/src/client/index.ts:333` and uses the `settings.launcher` slot while signed out. | Product-owned menu, recorded in gap 1 and the deviation. |
| Section icons | `AnonymousSettingsPanel.tsx:9-12,212-219` reads official primitives. The upstream `settings.section.icon` slot has no guest registrant. | Recorded in launcher gap 6. |

The resulting panel already combines a fork of the upstream shell, direct upstream section components where available and minimal data adapters. Keep `settings/describe` private and supply General stores and policies locally. Keep `account/watch` private and render the upstream account card with a local snapshot. Neither step grants a guest remote access.

## Metadata review and effort estimates

All 29 launcher `./src/*` imports have corresponding `sourceEntries`. The nine launcher gaps cover the More menu, General wiring, guest-only account rows, read-only Models, icons and version row. Its one approved deviation covers the menu, five sections, guest account controls and P12. Four navigation gaps cover projection, version row and link, and disabled navigation. The launcher holds the approval record. The navigation fork may also record it if per-package approval tracing is required.

| Proposed action at the time of the review | Estimate in delivery rounds |
| --- | --- |
| Delete the unused `ModelAccessCard.tsx` and unused `modelAccess` injection. Import the launcher panel from `@dshfast/client-settings-navigation/client`. Runtime behavior should remain the same. | 0.1–0.2 |
| With product approval, remove the four disabled guest account controls; retain the upstream login card and button. | 0.2 |
| Record why the six General rows cannot use guest registration. | 0.1 |
| Add upstream source lines to the read-only Models gap. | 0.1 |
| Record the plugin tab's `clientSync` and `retryClient` stubs. | 0.1 |
| Keep the registered More menu, icons, version row, preset fork, account card and shell. | 0 |

Two product decisions remain in the historical review: whether to keep all five sections accessible to guests when upstream omits Account, and whether to keep the four disabled guest account controls. The dead model card requires no product decision unless a new deployment-routing feature is proposed separately. The existing disabled-navigation extension is needed for the approved five-section design; its default is off, and existing tests cover signed-in behavior.

## Acceptance and security boundaries

Verify guest preset presentation, retry-button behavior, the disabled-navigation default, and model labels that distinguish “not configured” from “available after sign-in.” Keep `settings/describe`, `account/watch` and `pluginManager/listBundles` private. Guest rendering uses local data and read-only adapters. This source audit observed no calls to owner-only Remote services from the guest panel.

The audit classifies nine custom points by direct mounting, Host adapter, existing fork or custom implementation. It cross-checks `reuse.gaps`, `forkOf`, `userApprovedDeviations` and `sourceEntries`. Its two code/visual corrections, three documentation additions, two product decisions and their estimates describe the reviewed baseline. The source review recorded no code changes and does not establish live deployment parity.

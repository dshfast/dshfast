# @dshfast/client-agent-preset

[中文](README.zh.md) | English

Complete, marked fork of the official `@deepseek-ai/dsh-client-ui-agent-preset` (pinned `dsh-v0.3.0-alpha.1`, commit `741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`, MIT).

- Preserves every official controller/component behavior: real `load()`, introduce animation, refusal Toast/dismissRefusal, main=false handling, Coding Tools menu effects, official guides, official CSS and locales;
- The guides and preset descriptions use lowercase `dsh` in all eight languages.
- Host availability changes include
  - adds a distinct `unavailable` row state for platform limitations; it never reuses the official `broken` error state;
  - `presetOptions` keeps unavailable rows instead of hiding official modes from the composer;
  - the shared `PresetPicker` menu for new sessions and eligible ongoing sessions marks unavailable/broken items `disabled`, shows the localized gap as their description and guards `onSelect`;
  - `seat-store.select` returns refused for unavailable/broken ids;
  - `AgentPresetSection` renders platform-unavailable cards neutral gray with a localized badge/reason and no `role=alert`; true load failures keep the official red broken card;
  - all five official declarations and guides, including Chat mode, remain readable. Cloudflare Think has no official declaration to display.
  - the Creator entry stays visible but disabled while Cordis is unavailable/broken;
  - the Add-plugin Creator entry uses the same guard.
- The original package remains disabled in the inventory. The active package declares `origin: "fork"` and names the original package in `replaces`.
- Declaration sources are the pinned `@deepseek-ai/dsh-web-app/presets/*.patch.yml` exports, generated and verified by build checks.

Check with `node apps/web/tests/parity/run-host-capabilities.mjs`, `node apps/web/tests/parity/run-settings-navigation.mjs` and full local UI acceptance.

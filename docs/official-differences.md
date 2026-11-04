# Official UI and Workers adaptations

[中文](official-differences.zh.md) | English

The pinned upstream version is `dsh-v0.2.2-rc.1`. The client profile identifies unchanged upstream plugins, local forks and unavailable entries. Each fork records its source in `dshfast.forkOf`, and its reuse metadata describes Host requirements and limitations. The sidebar uses the official fallback branding.

The Chinese workbench and login use `<html lang="zh">` from the first HTML response. The active `@dshfast/client-locale-label` fork writes the official locale ID on activation and preference changes. It uses the upstream runtime, dictionaries and language control. The Chinese label remains 中文 and the preference is stored as `zh`.

[Client composition](../apps/web/composition.profile.json) · [Runtime boundaries](runtime-parity.md)

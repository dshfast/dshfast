# Official UI and Workers adaptations

[中文](official-differences.zh.md) | English

The pinned upstream version is `dsh-v0.2.2-rc.1`. The client profile identifies unchanged upstream plugins, local forks and unavailable entries. Each fork records its source in `dshfast.forkOf`, and its reuse metadata describes Host requirements and limitations. The sidebar uses the official fallback branding.

The public homepage at `/` and guest workbench at `/app` use the same locale prefixes. The public page registry lists the homepage for all eight languages. The workbench is excluded from indexing, the sitemap and public page views.

[Client composition](../apps/web/composition.profile.json) · [Runtime boundaries](runtime-parity.md)

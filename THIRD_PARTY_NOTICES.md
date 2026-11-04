# Third-party notices

DshFast is an independent derivative of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). It is not an official DeepSeek hosted service or an endorsement by DeepSeek.

The official source is pinned to `dsh-v0.2.2-rc.1`, commit `66491b05e3f05ad35bcdd4f6cd7ed26041d9e3db`, under `.submodules/deepseek-harness`. It remains unmodified.

- DeepSeek Harness: Copyright (c) 2026 DeepSeek, MIT. The full license is retained at [.submodules/deepseek-harness/LICENSE](.submodules/deepseek-harness/LICENSE).
- Upstream third-party notices, including Cordis and other vendored projects, are retained at [.submodules/deepseek-harness/THIRD_PARTY_NOTICES.md](.submodules/deepseek-harness/THIRD_PARTY_NOTICES.md); vendored license files remain with their source.
- Browser forks in `packages/client/dshfast-client-model-selection`, `dshfast-client-commands`, `dshfast-client-settings-navigation`, and `dshfast-client-sidebar-right` retain upstream MIT licenses. Each package records `dshfast.forkOf` with the exact package, source path, commit, and license, plus bilingual documentation of the adaptation.
- Worker protocol forks `packages/cloudflare-worker/dshfast-cloudflare-worker-session-host` and `dshfast-cloudflare-worker-wire-rpc` retain the upstream MIT license and exact fork metadata.
- Other compatibility seams import exported official components directly; they do not claim authorship of those components. The sidebar and documentation display the DshFast brand and the sidebar version is removed; these are approved branding adaptations, and the official mark and Settings version are preserved.
- DshFast-owned materials are offered under AGPL-3.0-only or the DshFast Commercial License. See the [licensing terms](LICENSE.md). Rights already granted under open-source licenses remain available. DeepSeek names and marks remain the property of their respective holders; the source license does not transfer trademark ownership.

The build keeps the full license inventory in a private build artifact. Browser assets carry the license notices for the code, fonts and other material they distribute. PDF.js data assets retain their upstream license.


When upgrading the upstream pin or adding a fork/dependency, review the metadata and licenses together.

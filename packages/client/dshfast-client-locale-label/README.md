# @dshfast/client-locale-label

[中文](README.zh.md) | English

Complete marked fork of pinned `@deepseek-ai/dsh-client-locale` (commit
`741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`, MIT). The built-in `zh`
display label changes from “中文” to the explicitly requested “简体中文”. The
internal locale id stays `zh`; the official runtime provides the persisted preference, language
selector, dictionaries and RPC contracts. DshFast maps that id to `/zh`.

The Worker and the active locale plugin both declare `lang="zh"` for Chinese.
The pinned plugin maps `zh` to `zh-CN` in its private DOM synchronization
function. Its public client API has no document-language formatter. The fork
uses the active id at that same write point on startup and after language changes.
Saved preferences and dictionaries continue to use the official ids. It is traceable through `dshfast.forkOf` / `dshfast.reuse.gaps`.

Global site titles enter through the official `LocaleFace` installation point.
`client-site-config/title-face` projects only the renderer's
`common/brand.localBuild` key from published titles, falling back from the active
language to English and then the site name. Until public titles arrive, the
renderer uses the local build label. All eight built-in translations spell
`dsh` in lowercase in that label. Every other dictionary entry is unchanged.

The adapter uses a single locale face and the existing dictionaries. The official
`AppFrame` and `DocumentTitle` still own document titles and session-name prefixes.
The adapter combines locale and public-title subscriptions and releases both
when disposed.

`siteConfig` is an explicit injected dependency. It has no locale dependency and
does not await public HTTP at startup, so concurrent composition can provide it
before locale-face installation without a service cycle.

`pnpm check:locale-fork` compares every `src/` file with the pinned official
package. In `client/index.ts` it allows the Config schema export, Chinese label,
document language id, three site title integration edits and the lowercase `dsh`
in one comment. Registration applies the same spelling to selected official UI
templates before interpolation. Single-locale extensions and parameter values
pass through unchanged. In each of the eight dictionaries it allows only the case change
in `brand.localBuild`. Any extra difference or a `forkOf.commit` that does not
match the pin fails. Follow ADR §9.5 when bumping the pin. Title and
subscription regressions live in `client-site-config/tests/title-face.test.mjs`.

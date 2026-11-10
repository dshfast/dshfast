# @dshfast/public-pages

[中文](README.zh.md) | English

Shared public document and metadata route registry for auth, SEO, sitemap, manifest and llms plugins. It installs no HTTP handler and does not publish pages itself.

`PUBLIC_PAGES` currently registers only `/`; `@dshfast/locale-path` owns language prefixes. SEO configuration describes registered pages without granting public access to new paths. Guests can also open the workbench at `/app` or its localized URL, such as `/zh/app`. It is excluded from the registry, public page views and search indexing. Session and workspace deep links still require login.

`PUBLIC_RESOURCES` explicitly registers sitemap, robots, manifest and llms. The former two use root paths; the latter two support canonical locale prefixes. Matching is exact and never grants a directory prefix. Each independent Worker producer owns its real response; absent producers are not simulated.

Verify with `node --experimental-strip-types packages/boot/dshfast-public-pages/tests/public-pages.test.ts`.

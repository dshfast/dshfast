# @dshfast/locale-path

[中文](README.zh.md) | English

The shared module owns public URL language prefixes. English uses the bare path. Each of the seven other languages uses its official locale id, including `/zh` for Chinese. The outermost segment selects the language.

- `canonicalizeLocalePath` maps case variants and the regional Chinese alias `/zh-CN` to canonical spelling. The Worker responds with 301 and preserves the query. Explicit English `/en/*` redirects to the bare path.
- `hreflangFor` returns the language id used by search alternates and the sitemap. For Chinese this is `zh`. `documentLanguageFor` returns `zh` for the HTML document and its Content-Language header. The locale-label fork keeps that same id after boot and language changes.
- Product components can call `workbenchLocale(location.pathname)` to select a workbench presentation. It returns the active language only at the exact, canonical `WORKBENCH_PATH` (`/app`) or its localized equivalent. Use `localizePath(WORKBENCH_PATH, locale)` to link there.
- Assets, APIs, plugin events, sitemap and robots endpoints retain their unprefixed paths. Use `splitLocalePath` and `localizePath` for public documents and app links. Run `pnpm check:locale-path` to check consumers.

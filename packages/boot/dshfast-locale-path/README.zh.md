# @dshfast/locale-path

中文 | [English](README.md)

共享模块生成公开 URL 的语言前缀。英文使用裸路径，其余七种语言使用官方 locale id，其中中文为 `/zh`。仅最外层路径段决定语言。

- `canonicalizeLocalePath` 将大小写变体和中文地区别名 `/zh-CN` 归一到规范路径。Worker 返回 301 并保留查询参数。显式英文前缀 `/en/*` 重定向到裸路径。
- `hreflangFor` 为搜索替代链接及站点地图返回语言 id，中文为 `zh`。`documentLanguageFor` 为中文的 HTML 文档及 Content-Language 响应头返回 `zh`。locale-label 派生包在启动和切换语言后保持相同的 id。
- 产品组件可用 `workbenchLocale(location.pathname)` 选择工作台布局。仅当路径为规范工作台入口 `WORKBENCH_PATH`（`/app`）或其语言版本时才返回当前语言。用 `localizePath(WORKBENCH_PATH, locale)` 生成对应链接。
- 静态资源、API、插件事件、sitemap 和 robots 端点保留裸路径。公开文档和应用链接使用 `splitLocalePath` 与 `localizePath`，运行 `pnpm check:locale-path` 可检查调用方。

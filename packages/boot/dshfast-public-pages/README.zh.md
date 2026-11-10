# @dshfast/public-pages

中文 | [English](README.md)

公开文档和元数据路由的共享登记表，供鉴权、SEO、sitemap、manifest 与 llms 插件使用。它不提供 HTTP 处理器或自行发布页面。

`PUBLIC_PAGES` 目前仅登记首页 `/`；语言前缀由 `@dshfast/locale-path` 统一处理。SEO 配置只描述已登记页面，不授予新路径公开权限。访客也可通过 `/app` 或带语言前缀的地址（如 `/zh/app`）进入工作台。工作台不进入公开页面目录、公开页面浏览量统计或搜索索引。直接访问会话和工作区仍需登录。

`PUBLIC_RESOURCES` 明确登记 sitemap、robots、manifest、llms。前两者仅根路径，后两者支持规范语言前缀。匹配严格到完整路径，不放行子目录；独立 Worker 插件负责真实输出，生产者未挂载时不伪造资源。

验证：`node --experimental-strip-types packages/boot/dshfast-public-pages/tests/public-pages.test.ts`。

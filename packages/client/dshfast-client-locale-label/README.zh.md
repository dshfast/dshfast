# @dshfast/client-locale-label

中文 | [English](README.md)

pinned 官方 `@deepseek-ai/dsh-client-locale` 的完整标记 fork（commit
`741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`，MIT）。把内置 `zh` 的显示名从
“中文”改为用户明确要求的“简体中文”；内部 locale id 仍为 `zh`，持久化偏好、
语言选择器、词典和 RPC 合同来自官方实现。DshFast 将该 id 映射到 `/zh`。

Worker 和已启用的语言插件都为中文文档设置 `lang="zh"`。固定的官方插件在私有
DOM 同步函数中把 `zh` 映射为 `zh-CN`，公开客户端 API 未提供文档语言格式化接口。
派生包在同一个写入点使用当前语言 id，启动与切换语言时保持一致。已保存的偏好和词典
沿用官方 id。可通过 `dshfast.forkOf` /
`dshfast.reuse.gaps` 追溯。

全局站点标题通过官方 `LocaleFace` 安装点接入：`client-site-config/title-face`
只为渲染器的 `common/brand.localBuild` 提供公开站点标题，按当前语言、英文、站点名称回退。
公开标题尚未加载时，渲染器使用本地构建标题。八种内置语言的本地构建标题都使用小写
`dsh`，其余词条与官方版本一致。

适配器沿用现有词典，只安装一个 locale face。官方 `AppFrame` 和 `DocumentTitle` 继续负责
页面标题与会话名称前缀。适配器合并语言和公开标题的订阅，随插件销毁释放。

`siteConfig` 是显式注入依赖；该服务没有 locale 依赖，启动时不等待公开 HTTP，
并发组合加载可在安装 locale face 前提供它，不产生服务循环。

`pnpm check:locale-fork` 将 `src/` 与锁定的官方包逐文件比对。在 `client/index.ts` 中，
只允许导出配置 schema、调整中文显示名和文档语言 id、接入站点标题的三处修改，以及将
一处注释中的 `dsh` 改为小写。注册多语言词典时，仅对指定的官方界面文案统一简称，
不改动插值参数或单语言扩展。八份词典各自只允许修改 `brand.localBuild` 中的品牌名大小写。
任何额外差异或 `forkOf.commit` 与锁定版本不一致都会使检查失败。升级时按 ADR §9.5 同步。
标题投影和订阅回归位于
`client-site-config/tests/title-face.test.mjs`。

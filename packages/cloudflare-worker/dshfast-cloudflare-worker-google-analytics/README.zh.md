# @dshfast/cloudflare-worker-google-analytics

中文 | [English](README.md)

此 Workers 插件使用现有站点设置，提供公开页面访问统计与独立的服务端转化统计，两者默认关闭。

## 配置和统计边界

- 生产环境使用本站的 GA4 `measurementId`，启用 `analytics.google.enabled` 后，只从配置的 HTTPS 站点源统计已登记公开页。Staging 默认关闭，需使用测试站专属数据流，并在该环境的站点设置中同时开启 `analytics.google.stagingEnabled`。开发与预览环境始终排除。此开关不影响搜索收录和服务端转化。
- `analytics.conversions.mode` 为 `off`（默认）、`aggregate`（第一方日计数）或 `google`（第一方计数，并向 Google 发送明确同意的事件）。Google 模式要求有效的衡量 ID 和 Worker Secret `GOOGLE_ANALYTICS_API_SECRET`；不得因配置失败静默替换目标。
- `analytics.conversions.campaigns` 为最多 64 个唯一公开活动标签；只接受字母小写、数字、下划线和连字符，最多 64 字符。未同意或不在白名单的活动不归因。
- 保留现有管理员授权及 revision CAS。Google 未收到同意时只做本地聚合；激活始终仅本地计数，不宣称完整用户级归因。

每次浏览都会打开一个短时有效的同源统计文档 `/api/site-analytics/frame`。Worker 在每次请求时核对部署环境、站点源、已保存的设置、已登记发布的页面及可用语言。该文档不包含应用界面或账号数据，只向 Google 标签提供登记的公开标题、规范网址及空的来源地址。标记为 `noindex` 的公开页面也可计数。每次浏览使用新的随机 `client_id`，广告信号关闭。支持 `credentialless` 框架的浏览器使用临时 cookie 存储。对其他浏览器，标签配置为仅在当前域名和统计端点路径使用带 `dshpv` 前缀的 cookie，有效期为一秒且不续期。

导航监听脚本会先检查 GPC、DNT、对应衡量 ID 的 Google 停用标志，以及已加入队列的 `analytics_storage` 拒绝授权指令。公开浏览量使用当前环境的衡量 ID 和页面访问开关。只有单独启用 Google 服务端转化才需要 API Secret。

## 可信转化与幂等

`recordConversion(env, event)` 只供可信插件调用，没有公共转化上报 API。注册由 Better Auth 成功创建账号后触发；激活由 Host 持久化完成 AI 回合后触发，每账号首次完成仅计一次，创建、排队、失败及取消不计入。结账由支付服务成功创建 checkout 后触发；purchase 仅由验签、确认付款并写入可信状态后的 webhook 触发，金额来自支付服务实收信息，不能用展示价格替代。开始结账可没有金额，purchase 必须提供实收 `value`、`currency` 和公开 `itemId`。

使用现有 D1 的附加表 `dsh_analytics_conversions` / `dsh_analytics_daily`。业务去重键按事件类型计算 SHA-256；不存原始账号/订单标识，不建立跨事件访客画像。单个 D1 batch 原子提交唯一回执和日汇总；并发/重放仅计一次，金额冲突拒绝。回执长期保留用于防止旧 webhook 重放，存储量随可信业务事件增长；不按页面浏览建立 D1 事件行。DO 对已记激活保留内存完成标记，避免每个后续回合重复写 D1，重启后仍由持久去重兜底。

Google 每事件使用新的随机数字点分 `client_id`，purchase 使用随机回执作为 `transaction_id`，不发送用户、会话、工作区或订单标识。广告用户数据与个性化均拒绝。固定目标 `https://www.google-analytics.com/mp/collect`，不跟随重定向、3 秒超时、至多尝试一次；超时或不明结果不自动重发，本地计数仍保留。HTTP 2xx 仅代表传输接受，不证明进入 Google 报表。所有统计失败均不得影响账号、AI 或支付结果。

`GET /api/site-analytics/conversions` 需要真实登录且属于 `SITE_ADMIN_USER_IDS`，只返回最近 30 个 UTC 日期的聚合计数/收入，禁止跨源和额外查询参数，响应 private/no-store。普通账号和匿名请求不能读取。现有全局 Google Analytics 编辑器展示该汇总及刷新操作。

## 官方复用与验证

固定版本官方 `product-analytics` 面向 Desktop Host 遥测，没有上述站点/商户/管理员契约，无法在保持行为的同时挂载或派生；故实现独立 custom 插件，不复制官方源码。客户端设置沿用官方组件。

`node --experimental-strip-types --test packages/cloudflare-worker/dshfast-cloudflare-worker-google-analytics/tests/*.test.ts` 验证真实处理器、SQLite 原子去重、并发重放、支付金额要求、载荷隐私、授权和失败关闭。客户端浏览器测试及 Host contract 分别验证同意和可信完成时点。测试全部拦截网络，不向 Google 属性发送事件，不宣称真实报表已验收。

参考：[Measurement Protocol](https://developers.google.com/analytics/devguides/collection/protocol/ga4)、[官方事件契约](https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference/events)。

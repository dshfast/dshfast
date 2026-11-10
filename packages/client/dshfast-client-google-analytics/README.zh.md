# Google Analytics 与转化同意

中文 | [English](README.md)

Google Analytics 设置包含两项独立能力。统计生产站公开页面访问时，只需填写 GA4 衡量 ID 并启用浏览统计。若要验证 Staging，请填写测试媒体资源的衡量 ID，并在同一编辑器另行打开 Staging 开关。配套 Worker 将第一方导航监听脚本加入页面，包括没有加载工作台的下游公开页面。每次访问已发布、已登记且对应语言可用的页面，浏览器都会在独立的同源统计文档中运行 Google 官方代码，来源地址为空，仅使用该公开页面的规范地址和登记标题。登录页、私人工作区和会话均不计数，查询参数和片段不参与上报。

导航监听脚本尊重全局隐私控制（GPC）、请勿跟踪（DNT）、对应衡量 ID 的 Google 停用标志以及已加入队列的统计存储拒绝授权指令。每次符合条件的浏览都生成新的随机客户端 ID。网页浏览统计禁用广告信号，也不会代访客授予统计同意。

转化模式由管理员在统一站点文档中设置：`analytics.conversions.mode` 为 `off`、`aggregate` 或 `google`。`aggregate` 只使用第一方每日计数。`google` 也不会自动获得用户同意；用户在官方「设置 → 通用」插槽里的原版 Switch 明确开启后，当前标签页的注册、开始结账及已验证付款才可由服务端发送 Google 事件。未配置时该控件保留禁用状态及本地化说明。授权只保存在插件内存，撤销、刷新或卸载即重置，不写 cookie/localStorage/sessionStorage，不创建持久访客身份。后台首次完成 AI 回合只在服务器汇总，不继承浏览器授权。

`conversionConsentSnapshot()` 和 `conversionConsentHeaders()` 是账号/支付插件的最小契约。只有同意后，唯一的 `utm_campaign` 值且匹配管理员 `analytics.conversions.campaigns` 白名单时才保留活动标签；不保存完整 URL、其他查询参数或 referrer。支付插件在结账时保存本次明确同意，可信 webhook 据此归因该付款；浏览器没有提交 `purchase` 的入口。原始账号和订单 ID 不进入 Google。

固定版本的官方 Desktop 统计插件需要带有账号和会话上下文的 Host。本插件复用官方通用设置插槽、Switch 和字段样式，复用决策及上游导出接口见 `package.json`。

运行 `node --test packages/client/dshfast-client-google-analytics/tests/*.test.mjs` 检查导航和同意回归。发布验收还会在 Chromium 中运行 Google 官方代码并核对网络请求，测试事件在发送给 Google 前被拦截。

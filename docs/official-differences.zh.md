# 官方实现与 Workers 适配

中文 | [English](official-differences.md)

固定的官方版本是 `dsh-v0.2.2-rc.1`。客户端 profile 声明哪些官方插件原样挂载、哪些通过自有包派生、哪些入口在 Workers 不可用。每个派生包的 `dshfast.forkOf` 记录来源，`dshfast.reuse` 说明 Host 接口和限制。侧栏使用官方品牌槽位的默认实现。

中文工作台和登录页从首个 HTML 响应起使用 `<html lang="zh">`。已启用的 `@dshfast/client-locale-label` 派生插件在激活及偏好切换时写入官方语言 ID，直接使用上游语言运行时、词典和语言控件。中文选项仍显示“中文”，设置偏好仍为 `zh`。

[客户端组合](../apps/web/composition.profile.json) · [运行时边界](runtime-parity.zh.md)

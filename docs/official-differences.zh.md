# 官方实现与 Workers 适配

中文 | [English](official-differences.md)

固定的官方版本是 `dsh-v0.2.2-rc.1`。客户端 profile 声明哪些官方插件原样挂载、哪些通过自有包派生、哪些入口在 Workers 不可用。每个派生包的 `dshfast.forkOf` 记录来源，`dshfast.reuse` 说明 Host 接口和限制。侧栏使用官方品牌槽位的默认实现。

公开首页 `/` 和访客工作台 `/app` 使用相同的语言前缀。公开页面目录登记八种语言的首页。工作台不参与索引、站点地图或公开页面浏览量统计。

[客户端组合](../apps/web/composition.profile.json) · [运行时边界](runtime-parity.zh.md)

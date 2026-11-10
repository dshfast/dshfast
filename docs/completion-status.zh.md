# 版本范围与验收

中文 | [English](completion-status.md)

本文记录更名前的实现。文中的包名和源码路径采用当前拼写；部署版本、测试结果及哈希值对应当时的构建。

此版本通过客户端、Worker 和 Think 插件交付自有功能。具体启用的条目见应用 profile 和 pack 元数据。服务供应商及功能开关由部署配置决定。发布前运行 `pnpm check`、`pnpm build:all` 和相应的浏览器验收。每次验收结果均以实际运行时间和构建版本为准。

[官方差异](official-differences.zh.md)

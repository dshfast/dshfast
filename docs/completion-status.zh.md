# 发布验证

中文 | [English](completion-status.md)

本文记录更名前的实现。文中的包名和源码路径采用当前拼写；部署版本、测试结果及哈希值对应当时的构建。

客户端 profile 和源码锁定文件记录该构建实际使用的插件与上游版本。对固定检出运行 `pnpm check` 和 `pnpm build`。本地和 Staging 浏览器测试分别说明各自实际执行的交互；验收结论仅适用于产生该证据的构建。

[源码锁定文件](../dsh-source.lock.json) · [客户端 profile](../apps/web/composition.profile.json) · [运行时边界](runtime-parity.zh.md)

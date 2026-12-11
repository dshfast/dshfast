# @dshfast/client-agent-preset

中文 | [English](README.md)

完整、标记的官方 `@deepseek-ai/dsh-client-ui-agent-preset` fork（pinned `dsh-v0.3.0-alpha.1`，commit `741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`，MIT）。

- 保留官方全部 controllers/components：真实 `load()`、introduce 动画、refusal Toast/dismissRefusal、main=false 处理、Coding Tools 菜单 effect、官方 guides、官方 CSS 与 locale；
- 八种语言的指南和预设说明统一使用小写简称 `dsh`。
- Host 可用性适配包括以下改动。
  - 新增独立的 `unavailable` 行状态表达平台限制，绝不复用官方 `broken` 错误状态；
  - `presetOptions` 保留 unavailable 行，不再在 composer 隐藏官方模式；
  - 新会话和允许切换预设的会话共用官方 `PresetPicker`，菜单项按 `unavailable`/`broken` 设为 disabled，description 展示本地化缺口，`onSelect` 防绕过；
  - `seat-store.select` 对 unavailable/broken id 返回 refused；
  - `AgentPresetSection` 将平台不可用卡片渲染为中性灰 + 本地化徽标/原因，不使用 `role=alert`；真实加载失败仍保留官方红色 broken 卡片；
  - 含聊天模式在内的五份官方声明与指南仍可读。Cloudflare Think 没有可查看的官方声明。
  - Cordis unavailable/broken 时 Creator 入口保持可见但禁用；
  - Add-plugin 菜单的 Creator 入口使用同一 guard。
- 官方原包在清单中保持禁用。启用的派生包声明 `origin: "fork"`，并在 `replaces` 中指定原包。
- 声明只读来源是 pinned `@deepseek-ai/dsh-web-app/presets/*.patch.yml`，构建检查生成并校验。

验证：`node apps/web/tests/parity/run-host-capabilities.mjs`、`node apps/web/tests/parity/run-settings-navigation.mjs` 与本地完整 UI acceptance。

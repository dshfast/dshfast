# @dshfast/agent-presets

中文 | [English](README.md)

本部署使用 `dshfast-think` 运行 Cloudflare Think。客户端保留 `standard`、`chat`、`ptc`、`minimal` 和 `cordis` 五个官方预设的标识，用于读取声明。

- 客户端、Worker、Think 与文档共用同一常量。
- Host 拒绝使用官方预设创建会话。
- 会话投影返回 `agentPreset: "dshfast-think"` 和 `agentPresetSelectable: false`。
- 五个官方预设的声明由 client 插件从 pinned 子模块的 `@deepseek-ai/dsh-web-app/presets/*.patch.yml` 生成，本包不复制官方声明。

## Availability copy

`./availability` 导出固定 `dshfast-think` 组合与五个不可用官方预设的中性徽标/原因、读取/选择/Creator 文案。它是标记 `@dshfast/client-agent-preset` fork 与 session adapter 的数据来源，不注册 slot、不渲染任何 UI。

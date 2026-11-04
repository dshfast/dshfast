# 参与 DshFast 开发

简体中文 | [繁體中文](CONTRIBUTING.zh-Hant.md) | [English](../CONTRIBUTING.md)

如果你怀疑发现了安全漏洞，请先阅读[安全政策](SECURITY.zh.md)，不要公开披露细节。

## 报告问题或提出改进建议

请先搜索[已有议题](https://github.com/dshfast/dshfast/issues)。报告问题时，请提供 DshFast 提交号、运行环境、最小复现示例和预期结果。提出功能建议时，请说明用户的需求以及如何验证改进是否有效。

## 开发与验证

请先阅读[开发指南](../AGENTS.md)，了解插件职责和 Cloudflare Workers 的运行限制。使用 [.node-version](../.node-version) 指定的 Node.js 版本和 [package.json](../package.json) 指定的 pnpm 版本，在仓库根目录执行以下命令。

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm dsh:init
pnpm check
```

保持子模块工作区干净。通过 DshFast 的适配器或插件扩展官方插件。如果需要更新锁定的依赖版本，请在拉取请求中说明原因。

提交代码前，运行 `pnpm --dir apps/web verify:release`，验证 Web 构建和浏览器行为。向 `main` 推送时，GitHub 会执行 [CI 工作流](../.github/workflows/ci.yml)中列出的检查。

## 提交拉取请求

- 每次聚焦一项改动。说明改动的用途，关联已有议题，并写明已完成和未能完成的测试。
- 界面改动请附上使用示例数据的前后对比截图。移除凭据、个人数据和本地配置。
- 修改有译本的文档时，请同步更新各语言版本，并在渲染后的页面上检查语言切换链接。
- 仅提交你有权贡献的内容。请阅读[许可条款](../LICENSE.md)，保留第三方声明。

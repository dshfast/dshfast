# DshFast

[![powered by dsh](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue?style=flat-square)](../LICENSES/AGPL-3.0-only.txt)
[![商业许可](https://img.shields.io/badge/Commercial-License-orange?style=flat-square)](../LICENSES/DshFast-Commercial.zh.md)

简体中文 | [繁體中文](README.zh-Hant.md) | [English](../README.md)

DshFast（`dshfast`）是一套基于 DeepSeek Harness 的开源代码模板。你可以用它构建 AI 产品、SaaS 和其他应用。

DshFast 遵循「一切皆插件」的原则，复用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的官方插件，并提供身份认证、数据库、文件存储、支付、多语言、邮件发送、邮件订阅、运营仪表盘和 SEO 等功能。你可以按需组合这些插件，加入自己编写的插件，构建新产品，并将整个应用部署到 Cloudflare Workers 等平台。

DshFast 通过 Git 子模块跟踪 DeepSeek Harness 的官方发布版本，保持与上游最新同步。

## 许可证

DshFast 为自有代码提供[两种许可](../LICENSE.md)。**两种许可都允许商用，包括运营收费 SaaS。**

| 使用场景 | 适用许可 |
| --- | --- |
| 个人项目、学习或研究 | AGPL v3 |
| 自行部署未经修改的版本 | AGPL v3 |
| Fork、修改或再分发 DshFast | AGPL v3，须按条款保留相关声明并在适用时提供源码 |
| 销售应用或运营收费 SaaS | AGPL v3 或 DshFast 商业许可 |
| 发布应用或运营托管服务，但不向用户提供修改后的 DshFast 源码 | DshFast 商业许可 |

### 开源许可

你可以根据 [GNU Affero 通用公共许可证第 3 版](../LICENSES/AGPL-3.0-only.txt)（`AGPL-3.0-only`，仅限第 3 版）免费使用 DshFast。根据第 13 条，如果用户通过网络与你修改后的版本交互，你须在显著位置提供入口，让这些用户免费获取该版本的对应源码。

### 商业许可

**每份许可覆盖一位开发者，项目数量不限。** [DshFast 商业许可](../LICENSES/DshFast-Commercial.zh.md)允许你开发、部署和销售闭源产品。团队中每增加一位按商业条款使用 DshFast 的开发者，就需要另购一份许可。使用成品的终端用户无需购买 DshFast 许可。

商业许可不允许将 DshFast 源码作为模板、启动套件、插件包或可复用源码包再分发。

### 第三方组件

无论选择哪种许可，DeepSeek Harness 和其他第三方组件都适用各自的许可条款。请保留相应的版权和许可声明。

版权所有 © 2026 DshFast

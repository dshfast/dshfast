# DshFast 安全政策

简体中文 | [繁體中文](SECURITY.zh-Hant.md) | [English](../SECURITY.md)

## 私下报告漏洞

**请勿在公开议题、拉取请求或讨论中披露漏洞细节。**

1. 打开 [DshFast 安全页面](https://github.com/dshfast/dshfast/security)。如果能看到 **Report a vulnerability**，请使用该私密表单。
2. 如果没有这个按钮，请[索取私密联系方式](https://github.com/dshfast/dshfast/issues/new?title=Security%20contact%20request&body=How%20can%20I%20reach%20the%20DshFast%20maintainers%20privately%20about%20a%20security%20concern%3F)，只需询问「如何私下联系 DshFast 维护者报告安全问题？」等待维护者确认私密渠道后，再发送详细信息。

## 私密报告应包含的内容

- 受影响的 DshFast 提交号、插件或功能，以及部署环境。如与 DeepSeek Harness 有关，请附上其版本。
- 预期行为、实际行为、可能受影响的用户和具体影响。
- 在你控制的环境中使用模拟数据复现问题所需的最少步骤。请从所有附件中移除凭据、令牌、Cookie 和个人数据。

## 适用范围与版本

请报告 DshFast 本身或其与 DeepSeek Harness 集成时出现的安全问题。如果使用旧版本，请提供对应的提交号，并说明是否也在 `main` 上观察到相同问题。报告问题前无需升级线上环境。

如果事件只涉及某个已部署的产品，请私下联系该产品的运营方。普通问题请参阅[贡献指南](CONTRIBUTING.zh.md)。

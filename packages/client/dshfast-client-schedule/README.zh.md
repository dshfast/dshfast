# DshFast 自动化任务

中文 | [English](README.md)

完整复刻固定版本官方 ui-schedule 运行源码与语言资源。推荐文案使用小写简称 `dsh`。唯一的行为改动是可选的 `onBeforeCreate` Host 回调在打开手动任务编辑器前执行。未提供时与官方一致；公开浏览插件用它触发登录，不能授予任何私有权限。

来源、提交与 MIT 许可证记录在 package.json；回归测试逐文件验证上游差异。

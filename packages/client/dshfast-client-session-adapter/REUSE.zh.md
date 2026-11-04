# 官方客户端 Host 适配

中文 | [English](REUSE.md)

该包向未修改的官方插件提供 Workers Host 服务。复用决策和固定提交记录在子模块及 dshfast.reuse 中。

- remote-mount.ts 在隔离的 Remote 作用域挂载官方 Gateway，共享真实 Connection、Typert 注册表和调用方 fiber。所有者权限由鉴权会话确定。
- settings-remote.ts 使用官方参数结构和 Connection RPC；数据持久化、元数据校验和冲突处理由 Host 决定。
- schedule-remote.ts 提供真实计划、修订和错误，官方 UI 负责面板、任务详情和会话入口。
- Connection 可用前使用官方 HTTP RPC 辅助函数。只有稳定入口缺少接口时，才使用元数据中记录的已导出 src 子路径。
- 适配层不复制官方 UI。查阅英文主文档定位各适配器支持的 Remote 方法、服务提供者、依赖和限制。

- `remote-mount.ts` 在隔离作用域调用官方 Gateway 的导出实现，复用真实 Connection、Typert 和调用方 fiber。Gateway 单独管理代次与 `$events` 生命周期，并委托生成的 `$mount`；remote-access 读取已认证 Host 的所有者基线，不再给初始本地授权。全局 Gateway 条目保持禁用，其余命名空间沿用适配层。非所有者共享不可用。
- `settings-remote.ts` 和 `schedule-remote.ts` 发送官方参数；Host 的 schema、持久值、修订和错误决定结果。计划页、侧栏、任务详情与会话菜单由官方 ui-schedule 提供。Connection 启动前使用官方 HTTP RPC 辅助函数；稳定入口未导出该函数，所用 `./src/*` 入口按固定版本登记。
- 官方权限插件使用实际目录。命令通过 Host 的持久回执执行；旧可用性包装器仅作未激活清单。凭据保留 Host 错误。会话生命周期归官方 api-session-controller，已移除假 sessions 服务。
- 设置页映射真实组合检查，禁用的原版插件仍可查看。Loader 中的静态组件不能标为可安装的包。官方会话与消息反馈入口禁用并提供本地化说明，写入拒绝；单独测试设置辅助函数，不挂载成伪造日志服务。
- 官方目录选择器访问真实命名空间，没有自制工作区模态框或会话转录文件系统。模型页复用官方提供商卡片插槽；`modelAccess` 说明平台 Gateway、所有者 BYOK 优先级及模型目录，不返回密钥。`llm.listProviders` 从同一来源推导可用状态。
- 四个固定官方预设声明与 `dshfast-think` 默认组合保持可读，完整的 `@dshfast/client-agent-preset` 官方派生包呈现真实加载错误和禁用模式。选用不支持的官方 ID 明确失败。声明由固定 `@deepseek-ai/dsh-web-app` 导出生成。
- 本地认证保留 HTTP 错误。没有账单服务，使用官方可空值；必须跳转但不可用的链接由官方组件适配层禁用。官方诊断统计关闭。空的动态运行和任务列表只陈述当前没有活动项，变更拒绝或报告无目标。静态加载器不提供 HMR。
- 设置与计划在成功写入、连接重置或所有者 SSE 通知后刷新，重连基线与修订去重保证标签页间收敛，通知不携带私有值。会话与工作区优先官方一元及 mux 契约，只有明确缺少端点才回退。实时文本继续走 Agent 流。见[验证说明](README.zh.md)。

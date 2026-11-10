> **历史快照 — 存档于2026-11-10。** 该快照保留了之前的文档及其部署证据，内容包含已被取代且内部不一致的状态说明；不要使用该快照来确定当前的能力或接受情况。原始文档中的链接仍保留其原始路径。请参阅当前的[document](../typed-remote-mapping.zh.md)]。

本文记录更名前的实现。文中的包名和源码路径采用当前拼写；部署版本、测试结果及哈希值对应当时的构建。

# 类型化 Remote 迁移映射（阶段 C）

中文 | [English](2026-11-10-pre-alignment-typed-remote-mapping.md)

当前传输方式：在 `packages/client/dshfast-client-session-adapter/src/client/index.ts` 中的自定义 `remote` 适配层，通过 `POST /api/session-host` 进行传输。

目标：通过官方 Host 检查点传递的 `@deepseek-ai/dsh-api-remotes` 客户端数据。

## 当时由自有 Remote 提供的命名空间

| 命名空间 | 适配层的方法 | 官方消息来源 |
| --- | --- | --- |
| `session` | 创建、派生、状态、页面、投影、列表、提示、声明、跟随、实时、选择模型、模型、模型目录、取消、队列、设置 | 会话控制器 |
| `workspace` | 列表、初始化默认值、创建、重命名、删除、设置标志、项目、目录 | 工作区控制器 |
| `workspaceFiles` | 列表操作、读取数据、读取字节数据、写入数据、删除数据、搜索数据、版本管理 | API工作区文件 |
| `settings` | 描述、修改、更新、打开设置文档 | 设置控制器 |
| `permissionPresets` | 目录/分类表 | 许可预设值 |
| `agentPresets` | 列出、阅读、选择 | 代理预设注册表 |
| `account` | 会话、登录、注销、功能 | 会计主管 |
| `commands` | 列出清单，开始运行 | 指挥界面 |
| `subagents` | 目录，消息 | 副代理人 |
| `toolResults` | 观看 | 工具结果显示在远程位置 |
| `goals`, `userQuestions`, `skills`, `fileReferences`, `sessionReferenceResolver`, `schedule`, `jobs`, `pluginManager`, `pluginInventory`, `llm`, `credentials`, `messageFeedback`, `sessionFeedback`, `productAnalytics`, `dynamicCordisRunner` | 被挂载到官方用户界面中的兼容性信息片段 | 各种 Host 套餐 |

## 迁移顺序

1. 将“custom seam”作为备选方案保留下来。
2. 首先，在 Worker 上添加官方的 RPC 描述符端点，用于 `session`。
3. 将`api-remotes`描述符添加到`session`中，并且仅适用于该命名空间。
4. 确认聊天功能的可用性、聊天记录、模型选择情况，然后进行索赔和后续操作。
5. 对于工作区/文件相关的设置，同样需要重复进行上述操作；接着是工具相关的设置和权限配置。
6. 一旦没有用户再访问该自定义命名空间，就将其删除吧。

## 已接入的会话桥接能力

现在，Worker 通过 `@dshfast/cloudflare-worker-session-host`（`src/remote.ts`）来处理官方的 `session/*` 端点，这些端点在官方的 `{ type: "client-request", payload: { args } }` 封装中呈现：

| 终点/末端 | 官方命令行参数 | Host调度 |
| --- | --- | --- |
| `session/list` | `{ _request: { cursor? } }` | `list`，所有页面 |
| `session/state` | `{ request: { sessionId } }` | `state` |
| `session/projections` | `{ request: { sessionId } }` | `projections` |
| `session/create` | `{ request: { sessionId?, workspaceId?, cwd?, agentPreset? } }` | `create` |
| `session/fork` | `{ request: { sessionId, messageId? } }` | `fork` |
| `session/rename` | `{ request: { sessionId, title } }` | `rename` |
| `session/selectModel` | `{ request: { sessionId, provider?, model, reasoningEffort? } }` | `selectModel` |
| `session/modelCatalog` | `{}` | `models` + 目录投影 |
| `session/cancel` | `{ request: { sessionId } }` | `cancel` |
| `session/page` | `{ request: { address, throughSeq?, beforeSeq?, maxMessages?, turnWindow? } }` | `history` + 共享日志切割 |

每座桥都通过相同的`handleSessionHostRequest()`/`SessionHostObject`路径进行调用，该路径与`/api/session-host`相同。因此，官方提供的调用和自定义调用的方式共享同一个持久性主机。当桥接出现故障时，会返回以下错误码：`gateway/arguments-invalid`、`gateway/bad-request`、`session/not-found`、`gateway/internal`等。

`session/page`通过其自有的记录构建方式，使用 `buildSessionHistory()` 从 `@dshfast/session-wire` 获取数据。这与 `session/follow` 快照所使用的密集型 `event.seq` 日志系统类似。`throughSeq` 表示包含性的切割操作（`-1` 表示空页面），`beforeSeq` 则表示较旧页面的独占上限，而 `maxMessages`/`turnWindow` 则应用了官方主机所制定的反向切割规则。如果切割操作超出了日志的可见范围，将会出现 `gateway/bad-request` 错误；如果直接使用的子代理地址出现问题，则会触发 `session/subagent-unavailable` 错误，直到桥接器能够正确映射子代理日志为止。

该客户端的适配层为`createOfficialSessionGateway()`，而主机则设置为`packages/client/dshfast-client-session-host/src/gateway.ts`。当该插件处于活动状态时，它会通过官方的Connection RPC发送正式的信封；在插件激活之前，则会通过同一源头的`fetch`进行通信。在本次升级中，迁移到的`session`命名空间的方法包括：

- 读取内容：`list`, `state`, `projections`, `modelCatalog`, `page`
- 突变类型：`create`、`rename`、`selectModel`、`cancel`

`fork`功能通过桥接接口实现，但用户界面方法仍然使用自定义传输方式，因为官方的`atSeq`边界目前还没有主机映射功能（Workers主机通过持久性消息ID进行分叉）。当端点本身不可用时，所有迁移后的方法都会回退到原始的自定义`/api/session-host`调用方式（出现`404`/`405`、`gateway/endpoint-unavailable`、`gateway/definition-unavailable`等错误）；对于业务和传输方面的故障，这些故障永远不会通过传统传输方式重新处理。

已迁移的流端点（阶段C中的流增量操作）：

| 终点/末端 | 运输 | 注释 |
| --- | --- | --- |
| `session/follow` | `/api/remote.mux`逻辑流 | 打开的快照 + 由 Host 从持久性行中预测的密集日志事件（`@dshfast/session-wire`）。辅助令牌的 delta 值保留在 `/api/agent-live` 上。 |
| `session/control` | `/api/remote.mux`逻辑流 | Host-wide基线；客户端本地投影的变化通过适配层进行交错处理。 |

仍然在自定义运输模式中：

| 方法 | 为什么它还没有被切换呢？ |
| --- | --- |
| `prompt` + 隐式形式：`claim` | 该自定义路径拥有相关的提示/声明信息，以及乐观的`rpcId`/live-process信号；要移动该路径，必须先获得官方的授权。 |
| `fork` | 官方边界是`atSeq`；Host目前采用的派生版本是耐用的`messageId`。 |
| `models` | 自定义模型选项辅助工具；官方描述符则使用`modelCatalog`来表示。 |
| `models`, `updateQueue`, `search`, `wait`, `observeEvent`, `observeProjections`, `observeState`, `events`, `attachment`, 桌面开放方式 | 目前还没有通过自定义会话接口来调用它们；可以在相关消费者被挂载之后才进行添加操作。 |

`session/page`是客户端适配层中的官方组件；只有直接代理地址才保留自定义读取功能。后续的快照仍然从最新的100个持久性消息开始生成，因此页面的完整日志序列空间仅在该窗口内有效，直到会话持续在该窗口内为止；后续的开窗操作则是一个后续的增量操作。

## 各命名空间的验收要求

C阶段的流增量通过`apps/web/scripts/acceptance-official-ui.mjs`进行了验证：该验证表明，在`/api/remote.mux`上同时打开了两个逻辑流，官方发布的快照/事件已经到达，聊天流仍然使用`/api/agent-live`，历史数据在重新加载后仍然保留，且浏览器没有报告任何控制台/页面/请求错误。

- 与方法名以及结果描述符相同。
- 仍然出现相同的错误代码（`ok/failed`远程信封相关错误），同时数据流帧也出现了问题。
- 在切换后，聊天、直播、历史记录和设置都能正常使用，没有出现任何回归问题。
- 自定义备用方案将持续生效，直到整个命名空间被迁移完毕为止。

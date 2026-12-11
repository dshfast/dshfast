# Remote 与传输接口

中文 | [English](typed-remote-mapping.md)

官方客户端通过适配层使用 Host 服务。不同命名空间可能使用官方一元 RPC、逻辑流或专有通道，须逐项核对支持的行为。旧 Phase C 记录见[历史映射](history/2026-11-10-pre-alignment-typed-remote-mapping.zh.md)。

## 通道

| 通道 | 用途与实现 |
| --- | --- |
| `POST /api/<endpoint>` | 官方 `client-request`、`server-response` 信封和类型化成功或错误；实现位于 Worker wire-rpc 及 Session Host 的 `src/remote*.ts`。 |
| WebSocket `/api/remote.mux` | 打开、传输、取消逻辑流，转发事件。Worker 管理 mux，Session Host 登记订阅。 |
| `POST /api/session-host` | 专有操作与兼容后备，使用同一所有者 DO；见 `worker-http.ts`、`durable-object.ts` 与 `service.ts`。 |
| WebSocket `/api/agent-live` | 由 Worker 桥和 Think 执行传递账号会话范围内的助手增量。 |
| `POST /api/session/uploadFileBinary` | 已鉴权的字节流使用官方导出的 HTTP 处理器，保留凭据与失败契约。见 `upload-http.ts`、`uploads.ts`、`@deepseek-ai/dsh-client-file-upload/src/http-route.ts`。 |
| `GET /api/auth-policy` | 公开、no-store，仅给出注册状态 `signUpEnabled`，不含账号数据。 |

私有通道先验证身份和所有者，共享 Session Host，不分别存储数据。公开 `/login` 按元数据选择组合；本地中英文登录的浏览器验收只见 `/api/auth-policy`，无 WebSocket。

## 一元 RPC

| 命名空间与方法 | 边界 |
| --- | --- |
| `session` — list、state、projections、create、fork、rename、selectModel、modelCatalog、cancel、updateQueue、page、prompt | `fork.atSeq` 通过官方 `buildForkSeed` 精确保留前缀并保守关闭未完成的工具，排除后续 SDK 内容。可编辑或移除排队输入，不支持 steer。执行领取与恢复属 Host。模型及强度需得到持久确认，每次接收冻结配置；提示词中的文件在事务内消费该会话的凭据。 |
| `workspace` — create、initializeDefault、rename、delete、insertBefore、insertSessionBefore、archiveSession、unarchiveSession、pinSession、unpinSession | Host 保存顺序与标志。归档原子检查活动，`workspace/session-active` 进入官方确认；`stopActivity: true` 先提交归档、取消置顶和删除活动计划，再取消 Think，闹钟重试。已归档会话阻止新提示和模型、工具步骤。动态子智能体关闭，无官方后代生命周期。 |
| `workspaceFiles` — list、stat、read、readBytes | 读取 R2 真实版本；修改与搜索仍使用专有操作。 |
| `directoryPicker` — list、createDirectory、pick | 按官方路径与目录导航契约持久保存逻辑目录。创建目录不登记工作区；原生 pick 不可用。 |
| `settings` — describe、mutate、update、replace、openSettingsDocument | 接受官方平面参数，保持持久修订号比较交换和实际错误；没有原生文档编辑。 |
| `schedule` — deliveryLimits、create、list、catalog、view、history、run、deleteInactive、edit | 真实存储及闹钟。复用官方 dsh-util-time 的 RRULE、Cron，支持 TZID、DST、COUNT、下一次和最近到期。编辑检查修订号，手动运行不消耗计划；每日、每周复用官方本地时间间隙或重叠解析。 |
| `fileUploads.upload`、`session.attachment` | base64 普通文件最多 8 MiB，与原始 HTTP 共用 R2 和凭据。中断或写入失败不会产生可用凭据。图片校验归属后返回 `IMAGE_PROCESSOR_UNAVAILABLE`，官方界面按零图片额度在上传前拒绝。 |
| `permissionPresets.catalog`、`commands.list/execute` | 官方选择器读取真实目录，经官方 `/permission` 解析与处理器更新会话策略，R2 执行权限校验。命令 ID、策略和回执原子提交，重放幂等，冲突和失败向 UI 报告。命令轨迹和 Agent 注入通知尚未纳入统一日志。 |

实际登记见 Session Host 的 `remote.ts`、`remote-workspace.ts`、`remote-workspace-files.ts`、`remote-settings.ts`、`remote-schedule.ts`、`remote-directories.ts`、`remote-uploads.ts` 和 `remote-permissions.ts`；所有者访问流见 `remote-access.ts`。

## 逻辑流和客户端

| 端点 | 实际行为 |
| --- | --- |
| `remoteAccess/follow` | 官方 RemoteAccess 和 Gateway 编解码器读取真实所有者 Host 的授权基线，到取消时结束。不接受请求方自报的所属账号或授权，未实现非所有者共享。 |
| `session/follow`、`session/control` | 打开快照及稠密日志事件，或控制基线及变更。直接子智能体地址被拒。已提交变更与变更回执使用同一持久修订号。 |
| `workspace/follow`、`workspaceFiles/changes` | 基线后发送替换帧；通知触发权威读取，初始、重连、取消管理生命周期。文件变化来自实际版本元数据。 |
| `toolResults/watch` | 由持久 `tool/result` 事件投影，重载后仍可查看已留存结果，区别于官方实时流。 |

文本增量另走 `/api/agent-live`。导航时关闭通道，持久会话继续执行。官方 RemoteStream 管理物理通道恢复，隔离的原版 Gateway 持有 Connection 代次。业务或协议错误终止；重连重新取基线或从持久游标继续，旧修订不能覆盖新值。

`packages/boot/dshfast-client-session-host` 提供会话、工作区、文件及权限网关，适配器用于 prompt、page、fork 和队列等。启用 Connection 后走官方 RPC，启动期间可同源 fetch。只有明确缺少端点（404、405、`gateway/endpoint-unavailable` 或 `gateway/definition-unavailable`）才回退。业务/修订冲突、验证失败、可能已提交的网络错误均直接上报。设置、计划保留官方形状及失败。隔离的 Gateway 负责命名空间的生成、注册和撤销；RemoteAccess 保留访问快照、迭代效果、回滚及 fiber 生命周期。该访问权与工具权限各自独立。一元、逻辑流与旧通道均使用 `{lastUsed, next}`，分别表示已执行的冻结配置及下次选择；实际供应商响应的模型来源单独持久化。

## 专有或受限能力

- BYOK 按所有者加密；describe 不返回密钥，仅领取时注入。读取或解密失败时阻止执行，只有未设置且明确启用平台消费时才可回退。模型和强度选择需持久生效，拒绝忽略请求强度的旧 Host。
- `pendingApprovals` / `resolveApproval` 绑定工具及暂停执行的身份。官方 UI 由所有者通知与会话生命周期驱动，仅用户选择成为决策；瞬时失败只有限重试同一幂等决策。取消和失败不能代替用户拒绝。`approvalModelContext` 投影官方 SystemPrompt 与 ApprovalService 通知，下一 SDK 步骤保存稳定的非人类通知，不唤醒推理。完整原生收件箱与统一命令历史仍有差距。
- Better Auth/D1 映射到官方账号 UI，退出保留 HTTP 错误；账单显式禁用，余额使用官方可空值。没有 DeepSeek OAuth 或计费服务。
- 上传凭据与提示接收在事务内提交。Think 通过长度及哈希校验分段读取文本或 base64。未消费文件 24 小时过期，持久 GC 限量重试并保留已接收、分叉引用；浏览器有独立的 PDF/Excel 预览，模型端没有文档解析器。文件写入走 R2/DO 的专有接口。
- 技能与引用从真实目录、工作区与会话数据适配。会话和消息反馈控件禁用，Remote 及 `/feedback` 明确拒绝；独立测试辅助函数不代表实际日志提交。
- 认证后的插件清单报告真实客户端和 Worker 条目的来源及 fiber 阶段，Think 与官方预设声明单独列出，阶段为空。管理器列出生成的 bundle 目录，L1 策略允许所有者启停 Gateway 提供方、网页获取及记忆，按账号持久化。动态安装、物理卸载、升级和注册操作明确报告部署限制。官方预设派生包显示五个官方声明和默认的 `dshfast-think`。Host 只接受固定组合。查询会话正在运行的预设前会先校验会话访问权。
- `/permission` 只修改当前会话。设置默认值只影响新会话，R2 文件操作实施真实策略。BYOK 与平台模式都不注册 `delegate_task`，历史 facet 可读，但在调用提供商前拒绝执行。终端、动态 Cordis、原生设置编辑器、HMR 重建及其他可选服务保留明确的能力边界。

## 类型、历史和验收

`pnpm check:types` 运行固定的 `WorkspaceAnalyzer` 和 `FaceModelEmitter` 生成 Remote 声明，依赖从编译器声明中读取，自有客户端、Worker、Think 和入口配置都严格检查。依赖提取使用 `noCheck`，自有检查保留所有诊断。实际文件数记录于 `.artifacts/typecheck/report.json`。

`@dshfast/session-wire` 从共享稠密日志生成 page/follow。`throughSeq` 含端点（−1 表示空），`beforeSeq` 不含端点；越界及直接子智能体地址显式失败。Think 负责已接收执行，Host 同步时保留排队输入。一个请求一个 Turn；批准和继续产生同一 Turn 的 Step。工具结果归原调用上下文，文本等待日志起点，等待批准不产生结束。生命周期保留标准请求 ID，独立于旧消息 ID。Step 身份稳定，每次执行持久去重统计，导入的未知结果保持未知。`runtimeInfo` 用来在线上供应商验收前核对目标 DO 版本。

运行 wire、映射、分页、队列/取消、修订冲突、流取消和重放测试，再通过真实浏览器检查来源、fiber 与交互。2026-11-10 的本地验收验证了 108 个清单条目、76 个对照和集成用例、7 个文档 Worker 和登录策略用例，并独立核对公开登录无私有流量。线上结果见[验收状态](completion-status.zh.md)。

会话投影基线、命令确认和控制变化共享原子修订号，聊天日志另有稠密游标，不用浏览器时钟伪造水位。精确分叉保留前缀和官方补齐事件；当前权限单独继承。见[官方差异](official-differences.zh.md)。

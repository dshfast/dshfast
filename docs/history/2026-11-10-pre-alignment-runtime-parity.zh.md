> **历史快照 — 存档于2026-11-10。** 该快照保留了之前的文档及其部署证据，内容包含已被取代且内部不一致的状态说明；不要使用该快照来确定当前的能力或接受情况。原始文档中的链接仍保留其原始路径。请参阅当前的[document](../runtime-parity.zh.md)]。

本文记录更名前的实现。文中的包名和源码路径采用当前拼写；部署版本、测试结果及哈希值对应当时的构建。

# Workers 原生运行时对齐（方案 A）

中文 | [English](2026-11-10-pre-alignment-runtime-parity.md)

状态：进行中。此文档记录了剩余的官方dsh运行时间。当前的部署使用官方的客户端Loader，基于静态的Vite插件组合；大多数业务调用使用自定义的`/api/session-host`传输协议；而迁移后的`session`一元端点以及`session/follow` + `session/control`逻辑流则使用官方的Gateway接口（参见下面的“阶段C”）。以下四个包需要使用官方浏览器运行环境，而不是其他UI接口。

## 尚待接入的包

| 软件包/礼盒 | 需要执行的操作/任务 |
| --- | --- |
| `@deepseek-ai/dsh-client-connection` | 官方 Host RPC + WebSocket 传输协议、连接生成过程、重新连接/流恢复机制 |
| `@deepseek-ai/dsh-client-modules` | 配备客户端模块系统的Cordis Loader，Host启动清单，bundle/asset的HTTP服务 |
| `@deepseek-ai/dsh-client-hmr` | `modules`服务与模块重加载通道 |
| `@deepseek-ai/dsh-client-ui-cordis` | `client-connection`、`cordis-client-runner`、`remote`/工具/侧边栏服务 |

## 锁定版官方子模块中的传输协议

- 一元RPC： `POST /api/<endpoint>` 使用 `{ type: 'client-request', rpcId, method, payload }`; 回复是一个装有相同内容的信封 `rpcId` 以及一个 `result`.
- 流复用：WebSocket在`/api/remote.mux`（网关为`stream-protocol.ts`）。
- 检查服务是由`@deepseek-ai/dsh-client-connection`安装的，并由API网关启动；重新连接和生成重置通知是这一流程的一部分。
- 客户端模块系统是在Cordis存在之前由页面内核构建的；`client-modules`仅将`loader.internal`注册为`ctx.modules`。

## 实施阶段

1. **Worker Wire Gateway**
   - 官方RPC信封解析过程中的错误及失败情况。
   - `/api/remote.mux` 在 Durable Object 中使用的 WebSocket mux。
   - 生成引导程序，并重新连接/恢复操作的功能。
   - 在 Worker 端执行身份验证/ Cookie 验证。
2. **模块注册表 + 加载器**
   - 需要提供关于启动manifest的信息，以及每个插件对应的客户端配置文件。
   - 实现`client-modules`所要求的页面加载器接口。
   - 通过清除缓存来启用/禁用功能或查看软件的版本状态。
3. **科迪斯跑者**
   - 为代理定义的插件提供沙箱环境；不具备任何通用的Node/Workers功能。
   - 跑步者注册信息以及`ui-cordis`渲染器相关设置。
4. **客户端迁移**
   - 请将自定义的`remote`适配层替换为官方的api-remotes。
   - 重新验证聊天流媒体功能、相关声明、统计数据、权限设置、模型信息以及历史记录。
5. **接受**
   - 62/62种官方客户端软件包处于激活状态（没有替代方案）。
   - `pnpm check`，部署情况；与官方dsh的渲染界面进行比对。

## 已确认的安全边界

在阶段1-4完成部署之前，`client-connection`、`client-modules`、`client-hmr`和`ui-cordis`不会加入插件组合中。根据`AGENTS.md`的规定，这些插件组合不会进行任何空服务或虚假传输的操作。


## 第 1 阶段状态（第 5 轮）

在 Workers-native 平台上实现：

- 带有官方标识的`POST /api/<endpoint>`/`client-request`/`server-response`信封。
- `POST /api/$events/result`已发送转发事件结果的确认信息。
- `WebSocket /api/remote.mux` 携带 `$events`、`session/follow` 和 `session/control` 逻辑流（采用官方开放/项目/结束/取消语法，包含编码错误帧，每流独立取消）。
- `@dshfast/client-wire-bootstrap`：注册了正式的连接生成源，打开了MUX模块，发送了`$events`指令，并启动了`connection.start()`操作。在已部署页面上进行了验证：可以看到`state = connected`指令正在执行中。

在`client-modules`能够执行操作之前，还有一些东西还没有完成。

- 官方的API Gateway客户端/类型为“远程迁移”（当前应用程序提供了一个自定义的`remote`服务）。
- `loader.internal.version === 'client'`；当前应用程序使用的是`@dshfast/plugin-loader-static`
- 由 Host 提供的 Boot Manifest 和 CJS 工厂包。

`client-hmr`依赖于`client-modules`；而`ui-cordis`则还需要使用cordis-client-runner这个沙箱环境。

## 阶段 C：会话命名空间与逻辑流

官方的单目`session/*`端点现在由Worker来负责处理。

- `@dshfast/cloudflare-worker-session-host/src/remote.ts`注册了通用服务`wireRpc`中的`session/list|state|projections|create|fork|rename|selectModel|modelCatalog|cancel`接口，并通过相同的`SessionHostObject`传输方式处理所有调用请求，该传输方式与`/api/session-host`一致。
- 现在，`@dshfast/cloudflare-worker-wire-rpc`为端点处理程序提供了经过身份验证的用户和Worker `env`，并允许处理程序触发编码的`RemoteFailure`，而不是将所有失败情况归结为同一个通用代码。
- `@dshfast/client-session-host/src/gateway.ts`是官式客户端描述符（`createOfficialSessionGateway`）；当可用时，它会通过官式 `connection.rpc` 发送官式 `client-request`，并在连接激活之前通过相同原生的 `fetch` 进行传输。
- 在`dshfast-client-session-adapter`中，适配层使用`list`、`state`、`projections`、`modelCatalog`、`create`、`rename`、`selectModel`和`cancel`这些官方检查点。当端点本身不可用时，系统会保留自定义的`/api/session-host`检查点作为备选方案。

### 增量接入 follow 和 control

- `@dshfast/cloudflare-worker-wire-rpc`现在实现了官方的`/api/remote.mux`多路传输流载体（`src/mux.ts`），包括每路传输的终止处理、编码错误帧以及`$events`生成握手机制。
- `@dshfast/cloudflare-worker-session-host` 通过 `src/remote-streams.ts` 提供 `session/follow` 和 `session/control`，并使用共享的 `@dshfast/session-wire` 序列器来构建持久性日志。工具事件在轮转过程中被投射出来；辅助令牌的增量更新则特意保留在 Agent-bound `/api/agent-live` WebSocket 上。
- `@dshfast/client-session-host`增加了浏览器逻辑流载体（`src/wire-stream.ts`）；适配层在`wireFollow`/`wireControl`中消耗该载体，而当流在打开快照/基线之前发生故障时，才会回退到自定义传输方式。
- `apps/web/scripts/acceptance-official-ui.mjs`现在正在验证MUX流的情况：它确认`session/follow`和`session/control`在`/api/remote.mux`上已经开启，官方提供的快照/事件已经到达，而且聊天流、历史记录加载以及DeepSeek目录仍然正常工作。

在已部署的Staging Worker上进行了验证（版本为`51802794-f8f6-4f29-bb66-5701fba8ee28`，之前的稳定版本为`782efe28-60ff-43fd-b5fe-9b551c53009f`）：官方端点返回的结果均为`ok`，适用于`list`/`state`/`projections`/`create`/`fork`/`rename`/`selectModel`/`modelCatalog`/`cancel`；浏览器聊天轮次以及`/api/agent-live` WebSocket流仍然正常工作；历史记录可以重新加载，设置也可以正常显示。聊天运行过程中没有出现任何页面/控制台错误；多次自动登录后，遇到了Better Auth的`/api/auth/get-session`速率限制问题，但这与会话桥无关。

不过，这种定制方式仍然被保留下来，这是设计上的安排而已。

- `session/prompt`（以及隐含的`claim`和乐观的`rpcId`信号）。
- `session/follow`和`session/control`——这些需要在Worker `/api/remote.mux`设备上使用会话逻辑流；而MUX仍然只服务于`$events`。
- `session/page`——历史记录被映射到官方的`SessionWireEvent`行中，并且在浏览器中与`rpcId`相关联；这种映射必须在切换到Host桥接模式之前完成。
- 从用户界面看到的`session/fork`——官方的请求边界是`atSeq`，而Worker的Host通过持久性`messageId`进行派生。
- `workspace`、`workspaceFiles`、`settings`、`permissions`，这些都是相关的型号和工具。

这种迁移仍然是可逆的：那些被保留下来的方法及其相关操作仍然保持不变，而官方路径则只适用于那些被列出的方法。

## 同阶段的 Host 加固

- Durable Object的代理属于所有者范围（`owner:<userId>:<sessionId>`）；浏览器仅提供其Session ID，而`/agents/...`则拒绝接受超出已认证所有者前缀之外的名称。
- 通过`prompt`启动Durable Object报警功能，使得在作曲家标签页关闭后，轮次操作仍然可以继续进行；当报警机制和浏览器处于竞争状态时，各种声明是幂等的。通过`transactionSync`实现记录替换的原子性操作。
- 该认证插件仅适用于受保护的API和私密HTML导航场景，对D1会话进行处理。而SPA的`/get-session`预算不再触发默认的Better Auth限制器（429重试循环表现为React渲染循环）。
- 每轮次在内存中限制执行次数。Better Auth内置的`database`限制器（在每个认证请求时都会执行删除操作）以及自定义的D1 `UPSERT ... RETURNING`限制器（需要处理用户登录时的写入操作）在这次部署过程中都出现了间歇性故障，导致`/api/auth/*`也受到影响。一个持久的全局限制器需要一个独立的存储机制（例如专用的D1数据库或辅助存储），并且会被作为后续处理的事项来跟踪；而内存中的限制器/自定义规则仍然会针对每个隔离实例进行限制。
- Worker和wire-RPC的故障会返回稳定的通用消息；诊断信息会保留在Worker日志中。

## 剩余逻辑流工作

- `session/page`、`session/prompt`（包含由警报产生的索赔）以及`session/fork`（包括`atSeq`）现在通过官方桥梁进行传输；而`prompt`则仍然返回`submissionId`的扩展数据，用于浏览器端的投影观测。
- `workspace/*`型的一元端点，以及`workspace/follow`型的基线/替换流，现在都运行在相同的桥接设备上；该适配器仍然保留着自定义的回退机制。
- 浏览器逻辑流将`pagehide`的拆除过程视为正常结束：当会话在Host上继续运行时，不再出现`/api/remote.mux`的断开现象，也不会出现`WireStreamFailure`的控制台错误。
- `session/state`目前会显示持久的输入队列，而`session/updateQueue`则支持编辑/删除功能（队列引导功能显然不可用）。警报会声称有一个轮次被排队，并且只有在成功完成索赔后才会重新安排时间，因此即使标签页关闭，多个已排队的请求仍然会继续处理。
- Host任务：一个持久的`schedule`存储，以及需要在`after`/`at`/`every`/`daily`/`weekly`时间内完成的Session Host报警任务，这些任务会被发送到现有的或新创建的Session中，并记录下交付历史记录；官方的ui-schedule界面在适配器的持久性优先的`remote.schedule`模式下能够正常使用；`daily`/`weekly`的时间计算是基于IANA区域的，而`cron`/`rrule`则仍然未被明确支持（`schedule/input-invalid`）。
- 系统提示信息是由每个 Worker 中的 Think 代理所内置的官方 `@deepseek-ai/dsh-system-prompt` 注册表（Cordis 上下文、官方指令、提示变量、官方 `renderPrompt`）生成的；Persona 插件提供了官方的 Persona-prefix 功能，而工具插件则提供了官方指令的相关信息。工作目录和根工作区配置文件（`AGENTS.md`/`CLAUDE.md`/local overlays，64 KiB 大小）通过内部 `SESSION_HOST` 绑定从会话工作区中读取；UTC 时间快照以及官方 `system-prompt/assemble` 演示流程是处于活动状态的。指令/时间/工作目录相关的信息会以 stable-id durable user-role 消息的形式被注入，并通过 `metadata.dshContext` 进行传输；这些信息通过相同的元数据过滤器隐藏在 Host 的转录界面之外，并在每个轮次中重新注入到系统中。用户全局指令存储在 durable 设置文档中（`dshfast:instructions`）；每步的时间快照会携带浏览器 IANA 区域信息（通过 `dshfast:client` 保持持久），同时还会包含 UTC 时间和经过的时间；而官方的演示流程则应用了产品标准化规则。
- 客户端的会话基线会分页到Host游标的末尾，而Host页面的大小为50，因此最近的空白占位符不会将较旧的、非空白的会话从工作区组中隐藏起来。
- Sessions和Workspaces是可以直接访问的：`/agent/:sessionId`和`/workspace/:workspaceId`可以通过官方的`uiWorkspace`导航服务进行访问。这些地址与官方提供的地址一致；那些未知的ID则会显示相关的本地化提示信息，然后自动回退到默认地址。而私有文档的路由路径则被设置为`noindex`，并且不会被机器人或网站地图所访问。
- 公共站点地图/机器人使用经过充分测试的正则器，采用带有地区偏好标识的标准URL，提供相互的hreflang替代方案，使用`x-default`，站点地图本身不使用noindex标记，并且为登录/API/代理界面设置了爬虫禁止规则。
- 产品网站配置是一个自定义的适配层：Worker通过`GET /api/site-config`发布已列出的公共信息（环境标签、品牌、公共链接），客户端插件则负责处理合并后的只读`ctx.siteConfig`数据，而只有dshfast自定义UI（Shell-Extras More菜单）才会使用这些数据。官方的dsh UI则保持不变。
- Session Host generation `default-v49`在R2侧架中推出，用于设置和用户相关的任务；Host暴露了`appendSessionEvent`，而AI Gateway提供方则将真实的SDK重试作为官方的`llm/retry`/`llm/retry-started`会话事件进行转发。Think compaction通过模型摘要器以及`compactAfter(800_000)`进行配置；手动的`compactNow`则对操作员公开，而两条路径都会产生官方的`compaction/start|summary|end`事件，用于记录节点操作。
- 作曲家展示了来自共享的`@dshfast/chat-skills`目录中的真实技能（以`/<name>`的形式调用，并作为持久隐藏的上下文注入），持久的消息反馈在设置文档中持续存在，引导方式采用中断后再接纳的策略，同时实施只读权限控制，从而将`delegate_task`从工具集中隐藏起来。
- 聊天提及和斜杠命令使用的是真实的 Host 数据：`@`文件候选者来自会话工作区（有限宽度优先处理）；`@`会话候选者则来自真实的会话列表，并带有规范的提及信息；而`/permission`列表/执行操作则通过官方的命令结果形式进行，同时会将预设值持久化到durable设置文档中。
- 后台作业会复制 createbuddy 的 durable `scheduleEvery` 调度器：通过 Interval Registrations 进行间隔注册，同时在 Session Host DO 中运行日志处理流程，该流程由警报驱动。`cleanupFiles` 会删除已被替代的不可变文件版本；`pruneSchedules` 则移除已结束的任务/交付任务；而 `recoverSubmissions` 则会唤醒对陈旧排队输入的处理。媒体/资产生成作业不在该范围之内（此部署中并未包含任何媒体产品）。
- “模型”设置页面由 DeepSeek 提供方的目录以及名为 `llm-deepseek` 的命名空间提供数据支持，其凭据参考为 `DEEPSEEK_OFFICIAL_API_KEY`。当没有配置相应的提供方时，模型发现功能会向 Host 请求资源（即使用存储的密钥进行网络调用），但如果 Host 也没有配置合适的提供方，则会将请求转发到 `llm/model-discovery-rejected`。
- 加密的每用户凭据（采用AES-GCM算法，密钥为`CREDENTIALS_KEY`）仅针对特定请求进行解密后注入到Think执行环境中；存储的密钥用于选择直接连接DeepSeek提供方，而未设置的密钥则保留用于平台AI网关路由。
- 每轮次的可持久设置值（在DO SQLite中经过修订和设定）适用于浏览器合并后的视图以及官方的`settings/describe|mutate|update|replace`远程控制界面；如果出现冲突，系统会返回`settings/conflict`而不是进行覆盖操作，同时还会报告无法使用原生文档编辑器的情况，这种情况绝非人为伪造的。
- 人在回路中的审批：一种通过 检查 工具调用的 Think 工具，会为轮次分配一个 `approval-requested` 记录部分；Host 会显示 `pendingApprovals` / `resolveApproval`（工具调用 ID + 决策），然后恢复的继续操作会被同步到持久性记录中。浏览器桥接通过官方 UI-审批流程 `remote.$on` 来呈现这些信息（以 `this` 为代理范围的 Cordis 上下文），仅轮询当前开放的会话，并通过相同的 Host 端点进行解决。这种卡片级验证需要一个稳定的测试环境来进行验证；Host 路径则由 `official_approval` 接受机制来保障。
- `toolResults/watch`是一种通过耐用的`tool/result`日志事件进行多路传输的流媒体技术（解析后采用JSON格式，否则为文本格式）；该技术的官方Host仅支持实时传输，因此重新加载后进行的后期检查就是该技术所增加的附加功能。
- 现在，Session Host处理程序仅对`/api/session-host`请求进行身份验证处理。在此之前，对于任何后续路由的未经验证请求（如公共的`/api/plugin-control` GET请求、静态资源请求），系统会返回带有`source: session-host`错误的401响应，从而隐藏了真实的路由路径，并进行了不必要的身份验证操作。
- 文件/设置/权限/工具在 Host 上的功能仍然被阻止；请参阅下面的表格，了解所需的服务以及实际的性能下降情况。
- 该多路复用器支持接收任何格式的JSON数据；各端点的参数验证工作则由相应的处理模块负责完成。
- 辅助令牌的增量数据默认保留在`/api/agent-live`中；请勿将其移动到SessionHost进行轮询操作（请参阅AGENTS.md中的相关限制）。

## 因 Host 能力受限而仍有差距的功能

请参阅[`docs/completion-status.md`](2026-11-10-pre-alignment-completion-status.zh.md)]，其中包含了关于P0–P3各个状态的详细信息，包括相关命令、证据以及各种替代方案。

剩余的官方命名空间无法仅通过“wire bridge”来忠实迁移；每个命名空间都需要具备该部署所不具备的“Host能力”。在那时之前，已挂载的官方用户界面仍然会保持其“不可用/禁用”的状态（遵循AGENTS规则：绝不伪造状态）。

| 表面 | 缺失的 Host 能力 | 当前真实状况/替代方案 |
| --- | --- | --- |
| `workspaceFiles` | **完成**：R2对象字节数（`FILES`绑定）加上DO SQLite元数据，属于不可更改的版本，采用官方的 unary + `changes`流格式。转录文件包含实际数据；设置/命令/子代理/权限部分则保持空白状态。 |
| `settings` | 没有 Host 设置存储/控制器（浏览器的适配层在内存中保留设置信息）。 | 在添加持久性针对每个所有者设置的文档（D1或DO SQLite）以及官方的命名空间处理程序之后进行迁移。 |
| `permissions`运行时间 | 没有 Host 权限强制服务；Think 代理在未经 dsh 权限设置的情况下运行。 | 现在，Catalog/preset远程接口可以仅提供读取功能；要实现强制性的操作，则需要得到Host的批准或遵循相关策略。 |
| `tools` / `toolResults` | 官方工具的结果并未被公开；Think工具的事件则通过会话日志来记录。 | 持续通过会话事件来更新官方工具视图；只有当消费者确实需要单独的流时，才进行`toolResults`的迁移操作。 |
| `subagents` | Think facet 子代理存在（`DshSubagent`），但并没有官方的子代理注册/目录桥接。 | 在映射完Facet注册表之后，需要安装目录桥接功能；执行此操作时需要使用子代理控制器。 |
| `commands` | 只有`/permission`命令在客户端适配层中得到了实现。 | 在迁移`commands/*`之前，先添加Host命令界面。 |

## 阶段 D、E 与业务后端（尚未开始）

- **真正的HMR重建**：官方的`client-modules`/`client-hmr`插件已经安装完毕，但Host并未提供启动清单、插件包，也未处理与图表修订/无效的帧相关的问题。`/plugins/events`仅用于保持连接状态。要实现这一功能，需要一个模块注册表以及由Host驱动的图表重建机制；在此之前，插件的更新需要用户重新加载页面才能看到（这是显而易见的限制）。
- **Cordis运行器沙箱**：`ui-cordis`已安装，但`dynamicCordisRunner`无法使用。执行代理定义的Cordis插件需要一个沙箱/隔离环境（例如动态 Worker 加载器或容器），同时还需要进行安全审查；没有虚拟运行器被安装。
- **终端**：需要PTY/子进程后端支持；Worker没有进程处理功能。官方的终端界面处于禁用状态，并附有本地化的说明文字。
- **计划安排**：需要使用`dsh-schedule` Host服务，同时还需要一个持久性的计划存储/警报循环机制；侧边栏中的相关选项被明确禁用了。
- **模型/任务**：模型选择和Agent任务由Worker端的Host缓存/队列来负责处理；官方的Host模型配置和任务控制器并未被挂载到系统中，因此它们的设置/详细信息无法被访问，实际上这些设置/详细信息是虚构的。

## 已接受的运行时限制（暂停推进）

产品的范围被有意地限制为完整的官方客户端界面覆盖范围，而以下运行功能则被推迟了。这些功能并非隐藏的：相关的用户界面仍然可见，并在适用的情况下显示不可用状态。

- **派生远程迁移**：`session`命名空间服务于官方的单目端点，浏览器使用这些端点进行列表/状态/投影/模型目录的管理，以及创建/重命名/选择模型/取消等操作；`session/follow`和`session/control`在网关流多路复用器上运行。而`session/prompt`/`claim`/`page`/`fork`以及其他所有命名空间（工作区、文件、设置、权限、工具）仍然使用自定义的`remote`适配层；完整的Host网关命名空间处理程序和官方的api-remotes描述符并未被迁移。
- **真实的HMR重建过程**：`/plugins/events`负责处理SSE通道的任务，但Host并不主动发送图形重建、修订或无效帧的指令；插件代码的更新需要在生产环境中重新加载页面才能实现。
- **Cordis适配层**：`ui-cordis`已安装，但`dynamicCordisRunner`不可用；代理定义的Cordis插件代码始终不会被执行。

这一边界与 `createbuddy` 中的 Cloudflare 实现方式相匹配（即静态插件启动模式，使用自定义的 Cloudflare API，且官方运行时包被标记为不可用）。

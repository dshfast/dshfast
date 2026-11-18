# 2026-11-17 归档的历史状态快照

中文 | [English](2026-11-17-pre-audit-completion-status.md)

本文记录更名前的实现。文中的包名和源码路径采用当前拼写；部署版本、测试结果及哈希值对应当时的构建。

这是旧状态页面的存档副本。以下所有提到“当前”、“此版本”或“此次部署”的内容，均属于原始证据日期，并非当前的断言。一些原始的摘要与后来的更改相矛盾；它们被保留下来作为历史记录，而非确认声明。有关已验证的范围和库存信息，请参阅[current status](../completion-status.zh.md)]。

---

# 归档时的实现与验收状态

更新时间：2026-11-10。本文档描述的是当前的工作环境状况，而非未经验证的部署版本的情况。实现方式、所声明的插件覆盖范围、运行时激活机制以及界面与交互功能的兼容性等都是需要单独评估的指标。其余的差异则被归类在[官方差异说明](../official-differences.zh.md)中。当前版本的详细信息与早期版本有所不同，相关记录保存在[历史记录](2026-11-10-pre-alignment-completion-status.zh.md)中。

## 能力与验收矩阵

| 区域/范围 | 当前的实现方式 | 仍然需要限制或证据支持 |
| --- | --- | --- |
| 官方消息来源 | 唯一的官方来源是锁定版本为`dsh-v0.2.2-rc.1`的clean submodule，提交版本为`66491b05e3f05ad35bcdd4f6cd7ed26041d9e3db`。检查操作包括释放标签解析、HEAD/树结构以及cleanliness方面的检查。 | 对所有的派生产品进行重新审核，并重新检查每个锁定版本更换时的`./src/*`导入情况。 |
| 插件组合 | 客户端列表来自元数据/配置文件；Worker和Think的列表则会被生成。被禁用的官方行仍然保留在库存中，且没有模块解析器。 | 一个 roster 行并不能证明其 fiber 是活跃的。本地/部署的浏览器接受性检查会关注来源和活跃的 fiber。 |
| 官方用户界面 | 声明覆盖的官方UI组件数量为62个：其中53个保持原样不变，9个正在使用的替代组件也被有效跟踪。官方插件仍作为默认选项使用。日程安排和权限设置则采用保持不变的官方UI和Host命名空间。会话日志和终端可用性相关的适配层会复用已导出的官方组件。文档预览功能也使用官方插件来实现。 | 通过包覆盖来实现完整的布局/状态/交互/本地化的一致性是不可能的。参考测试样例与完整产品之间的比较具有不同的范围。 |
| 对话与流媒体播放 | 官方聊天/对话、会话RPC/多路流媒体以及代理实时令牌流媒体共享同一个经过身份验证的拥有者。未改变的官方RemoteStream以及一个隔离且不变的网关负责恢复和连接生成过程。已完成的审批历史记录可以无需重新运行程序即可与实际保存的SDK结果进行比对；重复的继续元数据不会使终端工具的结果发生退化。 | Think 执行和压缩仍然是兼容性的实现方式。缺失的导入证据仍然未知。委托和直接代理执行/跟随功能不可用；没有注册任何假冒的`delegate_task`。仍然可能发生载体终止情况；经过测试的重连接与防止平台终止是不同的。 |
| 远程访问 | 未改变的官方Typert注册表和RemoteAccess需要依赖经过认证的Host作为基础。访问开始时处于关闭状态，命名空间使用实际生成的契约，而实际的Connection/Gateway/mux测试则涵盖了重新连接以及调用者相关的fiber拆除操作。已退役的自定义引导程序被禁用，不再参与库存管理。 | 共享的非所有者对等身份、授予/撤销以及策略管理功能并未实现。被隔离的检查点实际上是Host适配层内部的正式依赖组件；原始的全局检查点列表仍然处于禁用状态。服务访问权限与工具权限预设是分开的。 |
| 所有者存储与迁移 | 现有的`owner:<userId>:default-v49`存储身份在多个代码版本中都是稳定的。旧的拥有者快照和R2侧架都被验证过了；目标导入过程是事务性的，并且具有幂等性。 | 迁移失败时返回 503 错误，而不是默默地返回一个空命名空间。请不要为了进行代码更改而频繁更换身份。 |
| 创造与上下文的完整性 | 原始Host的创建是原子性的，并且对于提供的ID来说具有幂等性。官方的接口可以重复使用符合条件的空白Session，而无需重置模型/标题/状态；已启动或已归档的Session会获得一个新的ID，从而避免了放置冲突的问题。持久性指令快照会在活动的历史路径上进行更新或追加操作，同时保留用户/辅助程序的记录。 | 那些未注册、也未被归为特定目录类型的会话，是无法通过这种逻辑空间部署方式来处理的。这些会话会被直接拒绝处理，而不会被自动重新定位到其他地方。对于那些存在歧义的用户/助手历史记录分支，系统会保留它们原有的状态，而不是尝试进行合并处理。 |
| RPC与事件因果关系 | POST `live`始终具有可空值的明确结果；GET协议则保持原始状态。每个用户请求对应一个包含多个步骤的轮次。共享的事件排序会在更新之前启动上下文处理，同时保留审批结果在相关上下文中，并能够处理相同ID的更新/重放操作。只有持久性的结果才能关闭轮次；未知的遗留结果仍然未知。取消待处理的侧边栏引用属于正常操作；而主动打开失败的情况则仍被视为错误。 | 已与真正的严格客户/负责人进行确认，他们都是正式的组装人员和相关流程的负责人。关于复用/审批的相关证据则单独记录在下方。 |
| 执行恢复 | Host负责处理已排队的提交请求；Think则负责处理已接收的执行/历史记录。稳定的`requestId`、原子式的接收记录、取消的墓碑标记以及警报重试机制，都能确保相同的执行过程得以恢复。 | 故障测试会使用具有耐用性代理测试的真实本地 Host 来进行操作；这些测试并不会在提供方层面产生精确的、一次性的外部影响。 |
| 工作区存档 | 在 Think 轮次中，除非请求了 `stopActivity`，否则接收的 `workspace/session-active` 详细信息将作为正式结果返回。在 Think 取消之前，需要先提交已归档/解除活动的目标任务。警报重试机制以及提示/模型/工具检查机制可以保护中断的停止操作。 | 动态子代理执行被禁用，包括历史方面的执行挂钩操作；历史数据的存储与读取功能仍然保持。官方授权的后代系列活动/停止生命周期功能尚未实现。已经由提供方实施的工具效果无法被撤销。 |
| 设置 | 对每个宿主的持久性设置进行了修订，包括官方模式/默认模式、`describe/mutate/update/replace`、冲突检测功能，以及针对`update`的深度对象合并功能。浏览器写入操作将使用已认可的Host结果。 | 本地设置功能用于文档编辑的功能目前不可用（`hasDocument: false`）。 |
| 模型和凭据 | DeepSeek目录、由Host支持的模型发现、加密的凭据以及BYOK执行功能均已实现。独立的Cloudflare AI检查点仅在配置平台认证且gateway.available=true时才会使用官方的`credentialDot`/`credentialDotConfigured`绿色点标记。在加载/错误/不可用状态下，该点标记不会出现，也不会出现自定义的文本标记（R1状态为用户批准状态；该点标记表示平台的准备状态，而非API密钥）。平台AI检查点的 fallback功能要求同时取消设置BYOK并进行明确的部署启用操作；DshFast 默认禁用该功能。存储的凭据读取/解密失败会导致执行被阻塞，但仍可重试。 | Discovery需要配置好凭据。每个被接受的输入都会持久化并冻结相应的标准官方模型以及低/高/最高优先级的处理方式；审批流程将继续使用原有的配置。实际返回的模型来源与请求中的模型来源是不同的。提供方的执行证据会按照以下方式记录下来。 |
| 工作区文件 | R2包含不可变的字节数据和DO元数据；官方文件读取/修改流；自定义的Host变异操作；官方文档预览。 | 这是一个逻辑工作空间，并非原生进程文件系统。 |
| 文件上传 | 在 R2 中，保持不变的官方上传 Worker 和原始 HTTP 处理程序会将普通文件上传到 8 MiB 大小的限制。会话收据会被原子性地处理，同时会立即接收文件；Think 会验证文件的大小，并提供一个有界只读的文件工具。 | 未消费的收入在24小时后自动失效；有界持久性GC能够重试R2/SQL失败的情况，并保留已认可/派生/引用的文件。这些文件被标记为`maxImagesPerMessage: 0`，并被明确拒绝处理；模型端的PDF/Office解析功能则不存在。浏览器预览是一种独立的实现能力。 |
| 工作区目录选择器 | 不变的官方浏览器选择工具通过官方RPC接口来创建或读取持久性的逻辑目录。在确认之前，创建文件夹并不会被记录下来。 | 这些其实只是逻辑目录而已，并非真正的原生进程文件系统；原生操作系统会明确拒绝处理这些目录。 |
| 预设代理设置 | 这个派生版本保留了官方ui-agent-preset的所有功能，包括其控制器/副本/加载/动画/指南等元素；设置和 composer 渲染了四种内置模式以及规范的当时的 Think 预设标识；平台不可用时的官方选项则呈现为中性的灰色状态，并带有本地化的说明（没有红色的加载失败样式或role=alert），真正的加载失败情况会保持官方的红色故障状态，四个锁定版本仍然可以阅读，只有真正不可用的功能（如Cloudflare Think查看器、创作者功能、切换功能）才会被禁用，并且带有本地化的说明。 | 执行部分采用 Cloudflare Think 的 插件组合；PTC/Minimal 则遵循官方 Coding Tools 的可见性规则。在 Remote、Host 以及传统回退方案中，官方 ID 的选择/创建是被禁止的，且不会进行别名处理。 |
| 插件管理 | 未改变的官方插件页面仍然呈现真实的内置库存，仅具有只读功能；`remote.pluginInventory`/`remote.pluginManager`是由适配层提供的，没有所有者级别的开关，也没有写入路径。被禁用的原始文件和由部署生成的文件仍然属于真实的内置库存；不存在合成安装包。 | 请安装或升级相关软件，或通过注册表进行配置。如果软件无法使用，请明确说明原因（例如：包管理器或进程运行出现问题），切勿假装成功。在版本1的更新中，所有与所有者权限相关的设置选项都被删除了。 |  | 账户与反馈 | “Better Auth”功能下的个人资料设置和登出功能确实是真实存在的。而关于正式账单生成以及对话记录反馈相关的设置则仍然处于禁用状态。 | DeepSeek不提供任何账单提交或官方记录服务；也不提供任何虚构的余额信息、重定向处理结果或反馈信息。 |
| 安排日程 | 适用于持久性任务/历史记录以及警报通知的支持，相关代码分别为`after`、`at`、`every`、`daily`、`weekly`，此外还有官方的`rrule`实现。这些功能的实现方式可以参考官方文档中的Schedule RPC部分，具体路径为/catalog/view/history/run/edit。 | RRULE算法会重新使用锁定版本的官方`dsh-util-time`导出数据（TZID、COUNT、DST、最晚到期时间）。定时编辑操作会重新计算相关事件，而手动操作则保留已存储的事件信息。Cron系统使用锁定版本的官方引擎，具有持久性编辑/重启/手动操作/最晚到期时间的特性；每日/每周的时间间隔或重叠问题则通过重新使用官方的时间库来解决。 |
| 背景维护 | 这种持久性的时间间隔记录功能，以及运行日志功能，能够支持文件清理、任务调度优化，甚至在没有打开浏览器的情况下也能实现文件的恢复操作。 | 这并不意味着与所有官方 Host 职位的能力是完全相同的。 |
| 工具审批流程 | Think 处理审批请求，Host 的决策是原子性的，相同的输入会导致持续的流程，而官方卡片则拥有持久的生命周期记录。已承诺的通知和会话引用时长决定了展示方式。用户界面的取消或错误操作不会导致拒绝；明确选择的幂等决策具有有限的可重试次数。会话身份确保了工具调用的唯一性。 | 工具同意的条款仍然非常明确；审批政策从不拒绝那些需要获得同意才能进行的操作，而是选择直接给予同意。在本地测试中，使用的是真实的SQLite/DO/Sessions以及实际的官方PendingApproval功能，同时采用了隔离的模型传输方式；而实际提供方的证据则保持独立状态。 |
| 权限声明 | 在获得官方许可的派生代码中，保留了其原始/默认/事件算法；实际的R2操作会强制执行每个会话的沙箱环境，并为新的会话设置独立的默认值。不变的ApprovalService/SystemPrompt会继续生成持久的过渡通知以及下一个SDK阶段的当前上下文信息，而不会唤醒推理过程或增加用户的轮次。 | 逻辑文件策略并非原生进程沙箱机制，也不适用于网络管理。历史派生文件仍遵循当前的源策略。相关命令/通知并未被统一到标准的用户界面日志中；完整的原生代理收件箱、自动审核功能以及针对每个操作的异常处理功能仍然缺失。 |
| 终端机/PTY | 官方终端插件仍然保持挂载状态；Host服务报告无法使用，同时导出的官方指南/说明也因语言本地化问题而无法正常使用。 | 没有PTY或子进程后端处理机制。也没有虚假的终端执行方式或自定义的文字预览功能。 |
| Cordis执行/ HMR | 官方界面仍然包含在那些无法被追踪的 Host 所提供的插件组合中。 | 该环境不支持动态代码沙箱、针对各个插件的构建服务，也不支持真正的图结构重建或无效化处理。对于代码的修改，仍然需要重新部署或刷新页面才能实现。 |
| 身份验证 | 更好的认证机制 + D1；公共注册功能已关闭，同时提供了可见的针对残疾用户的注册选项，以及明确的管理员配置路径。`/login`仅通过官方加载器启动其元数据声明的登录插件；没有启动任何私有的控制、RPC或WebSocket通信。 | 已退役的共享凭据在未被删除历史数据的情况下仍会被拒绝。身份验证的HTTP限制会使用真实的D1适配器来处理各种情况；存储失败则会导致操作失败。邮件验证/重置以及Google登录需要单独进行配置。 |

## 本轮审查的部署

版本`9bb34f55-bdd1-48e7-8ed5-7012b4bd58dc`，部署版本`165be82f-4929-44f5-92bb-2b9244f1d6b3`，在`2026-11-12T10:34:52.174657Z`接收了100%的测试流量。没有进行任何Git提交或推送操作。保留了Worker、D1/R2绑定、认证/加密密钥以及`default-v49`提供方的存储身份。该版本保持不变地加载了官方的Plugins页面，并通过一个只读的适配层来提供`remote.pluginInventory`/`remote.pluginManager`/`remote.pluginRegistryProbe`服务（没有使用所有者级别的开关功能，安装/更新/卸载时明确显示不可用错误）。提交1中移除了自定义的所有者级别插件管理功能，以及`client-route-address`的深度链接插件和Cloudflare AI Gateway提供方的管理功能；该部署仅支持BYOK模式，会话选择采用官方的内存存储方式。该版本**不**声称这四个官方模式可以在这种Workers-native Host上运行。


### 当时的部署记录

| 版本ID | 部署ID | 创建时间 | 范围 | 证据 |
| --- | --- | --- | --- | --- |
| `9bb34f55-bdd1-48e7-8ed5-7012b4bd58dc` | `165be82f-4929-44f5-92bb-2b9244f1d6b3` | `2026-11-12T10:34:52.174657Z` | 阶段1：100%；最终阶段的官方严格行为规范；零模型预设 + 官方界面设置；R1模型配置；资源哈希值完全匹配 | `.artifacts/harness-handoff/workers-native-plugin-management-deployed-final8/deployment.json` |
| `5ce7918b-f8db-4f6e-8cca-5d1754489c18` | `385657b7-efbf-41e1-bb9c-a85b5a441902` | `2026-11-12T04:34:50.431672Z` | 历史记录；插件管理 + R1 | `.artifacts/harness-handoff/workers-native-plugin-management-deployed/deployment.json` |
| `a2b9e3dd-a6a8-4be5-aba2-14620ae4617a` | `0463e1d1-27fd-4ed1-92af-73a6fcfb4415` | `2026-11-10T18:41:44.941672Z` | 历史性的 | `.artifacts/harness-handoff/gateway-provider-ui-deployed/deployments.json` |

| 检查 | 证据与范围 |
| --- | --- |
| 部署与流量 | 当时的 Staging Worker 版本为`9bb34f55-bdd1-48e7-8ed5-7012b4bd58dc`，部署方式为`165be82f-4929-44f5-92bb-2b9244f1d6b3`，`2026-11-12T10:34:52Z`的流量达到100%；之前的`5ce7918b…`则被保留作为历史记录；更早的`a2b9e3dd…`、`f33c996e…`、`59528c97…`、`cb6a3d4d…`、`cd89bf02…`、`2e37ee02…`、`157987bf…`以及`853f9e7c…`也被保留作为历史记录。`.artifacts/harness-handoff/workers-native-plugin-management-deployed-final8/deployment.json`则被保留下来。 |
| 完整的源代码/构建检查点 | `pnpm check`和`pnpm --dir apps/web build`通过了部署后的检查。严格检查结果显示：205个由客户端拥有的文件，以及82个Worker/Think文件；有623个官方导出文件；52个本地包；UI声明为62个（其中53个是未改变的官方文件，9个是已跟踪替换的文件）。`probe-r1-final8/gates/check.log`和`gate-build.log`；最终构建版本包含14个可部署的模块。 |
| 局部应用 | 在最后的树形结构中通过了`2026-11-12T10:12:05.096Z`：en/zh四种官方卡片均为中性灰色，没有`role=alert`；进行了四次声明操作， Coding Tools 5↔3；设置了指针/键盘防护装置，重新加载Think，激活了派生/禁用原始库存，实际状态符合一致性要求。通过了`.artifacts/harness-handoff/probe-r1-final8/gates/gate-local.log`；报告了`.artifacts/acceptance/local-ui/report.json`的情况。 |
| 狭窄的视窗区域（插件页面） | 官方行为已恢复：`PluginManagerPage.module.css`与锁定版本的文件内容完全相同（差异为空）；720×800分辨率下使用的是官方规定的`shell.leading`抽屉开启方式以及`--plugin-page-inset: 20px`，并非自定义的固定层。探针显示`position: static`，该部分区域可见且可点击；抽屉的开启宽度为280像素，关闭后内容区域恢复到720像素。`.artifacts/harness-handoff/probe-r1-final8/AUDIT.md`。 |
| 官方浏览器中的相关引用内容 | `pnpm acceptance:parity`在锁定版本中通过了所有13项检查，包括Host能力以及设置导航方面。`.artifacts/harness-handoff/probe-r1-final8/gates/gate-parity.log`；相关报告位于`apps/web/dist/parity-evidence/`之下。 |
| 模型设置 | 在官方的 Models 页面中，展示了两个独立的提供方。原始的 `deepseek-official` 提供方保持其官方的提供方/密钥/检查点/目录界面的功能，并且其执行逻辑保持不变（Host 会读取其 `baseURL`、`models` 和 `apiKeyEnv`；由用户自定义的模型则通过直接路径进行访问）。由操作员管理的 `cloudflare-ai-gateway` 提供方拥有自己的 ID/命名空间，其凭据的官方平台就绪状态为绿色（仅在使用且可用时才会显示）；该提供方没有可编辑的 YAML 或 Cordis 提示信息。即使存在用户自定义的密钥，显式的检查点选择仍然会使用平台认证；显式的 DeepSeek 选择则不会默默地回退到平台，而损坏的用户自定义密钥也无法阻止检查点的正常运行。那些保留下来的旧模型 ID 仍然被标记为适用于旧会话的兼容选项。在 staging 环境中对 `9bb34f55-bdd1-48e7-8ed5-7012b4bd58dc` 进行了验证：检查点可用，DeepSeek 凭据依赖项不可用；两个提供方组以英文/中文显示，且没有出现控制台或页面错误；同样的情况也适用于 `promptRequests: 0` 和 `.artifacts/acceptance/model-settings-deployed/latest.json`。 |
| 版本显示 | 通用设置版本行在应用版本之后附加了锁定版本，这些版本分别来自`apps/web/package.json`：中英文都显示当时的产品名称与版本 0.1.0，以及上游版本 dsh-v0.2.2-rc.1。`DeepSeek Harness`是到`https://github.com/deepseek-ai/deepseek-harness`的原生链接；标签链接则指向`.../releases/tag/dsh-v0.2.2-rc.1`。这两个URL都是在构建时从`dsh-source.lock.json`仓库/标签中派生出来的（`.git`已移除，标签已编码），而不是由组件常量决定的。外部链接使用`target="_blank" rel="noopener noreferrer"`，键盘可聚焦功能已启用，主题/窄布局已验证。没有最新的跟踪信息，应用版本未被替换，侧边栏版本仍然缺失。 |

| 已部署的会话插件清单（无模型） | 来自 staging 版本 `59528c97…` 的历史证据（未重新运行 `9bb34f55…`）；官方“会话插件”组，Cloudflare Think 的默认设置，生成了 6 行数据，选择器列出了所有 5 个预设；标准行的数据等同于锁定版本中的投影数据；真实的键盘折叠/展开功能；搜索结果是否成功；全局客户端库存信息；灰色的 Agent-presets 状态；品牌为 `DshFast`；管理功能不可用；需要重新加载或处理缺失的会话；`promptRequests: 0`。`.artifacts/harness-handoff/session-plugins-deployed-report.json`，截图。 |
| 已部署的预设接受模式（零模型） | 在`9bb34f55…`上实现了精确的版本/运行时间匹配；en+zh：4个官方版本以及Think的派生版本处于中性灰色不可用状态，且没有`role=alert`/红色徽章；四个声明与锁定版本完全一致；设置中的Coding Tools从5↔3切换； composer菜单中有5行代码，其中Coding Tools处于开启状态（3行处于关闭状态）；灰色的官方版本行被禁用；真实指针/键盘保护功能已启用；Creator和Think的读取功能被禁用；重新加载默认配置为当时的 Think 预设标识；活跃的派生版本与禁用的官方版本库存并存；`promptRequests: 0`，0个控制台/页面错误。真实的设置设置和composer的截图已保存。`.artifacts/acceptance/preset-deployed/latest.json`。 |
| Cloudflare Think命名规则 | 共享的可用副本使用了`Cloudflare Think`（英文）/`Cloudflare Think 模式`（中文）格式，同时为其他语言版本提供了本地化的Cloudflare Think标识。默认设置中的卡片、 composer菜单以及面向会话的标签都使用这些共享的副本；而规范ID则仍为当时的 Think 预设标识，存储方式、协议和运行时行为保持不变。已部署的英文/中文版本报告表明，设置卡片和composer菜单中确实包含了新的名称；相关的截图分别为`.artifacts/acceptance/preset-deployed/settings-gray-*-mwdf51e4.png`、`composer-menu-*-mwdf51e4.png`和`preset-*-mwdf51e4.png`。 |
| 灰色可利用率回归分析 | 当地和分阶段报告称，官方卡片显示`data-availability="unavailable"`类别，为`cardUnavailable`（而非`cardBroken`），没有`role=alert`；测试样例中的中立徽章/理由也与此一致。而测试样例`broken`则仍然在官方参考标准和自定义派生版本中均显示出正式的红色警报卡片。`apps/web/dist/parity-evidence/agent-preset-{unavailable,broken}-*-*.png`。 |
| 官方版UI界面（零模型） | `node apps/web/scripts/acceptance-browser.mjs --only official-ui`与`DSH_ACCEPTANCE_SMOKE_ONLY=true`：在`9bb34f55…`上通过检查，版本与检查一致，品牌为`DshFast`，侧边栏版本隐藏，派生功能激活/原始功能禁用，没有`/api/session/prompt`。`.artifacts/acceptance/preset-deployed/official-ui-smoke.json`（针对双提供方ID的`group/model`进行了目录更新）。 |
| 提供的资产 | Entry `/assets/index-Y9W_EkhZ.js`的sha256值与本地构建的`def4d582d31b84b170be3474326b6dbe63c712a9d727627465471fc1180b56c5`完全一致。同时，`.artifacts/harness-handoff/workers-native-plugin-management-deployed-final8/deployment.json`也与此一致。 |
| 执行边界 | 只有目录/读取功能已恢复。而官方标准/PTC/最低要求/ Cordis功能在基于该 Worker 的部署环境中仍然无法使用；这些功能会以中性的灰色不可用状态显示，并且无法通过选择或使用官方标识来启用这些功能。真正的声明加载失败时，仍会显示为红色的故障状态。 |

### 前一次审查的部署（`853f9e7c`）

以下表格记录了之前用于历史的`853f9e7c-d023-4920-bb6e-7eea09d6514a`/`f471d225-5193-41f2-b78a-dc73ed8bf850`相关证据；这些证据并不适用于当前正在实施的`ef8fb5d4`部署。

| 检查 | 证据与范围 |
| --- | --- |
| 完整的源代码/构建检查点 | `pnpm check`和`pnpm --dir apps/web build`通过了测试。严格的检查涵盖了126个拥有的客户端以及80个Worker/Think文件，还包括了相关的条目和Vite。共有52个符合标准的案例；460个当前官方导出的文件；45个本地包；62个UI声明（其中57个是未改变的官方文件，5个是经过跟踪替换的）。`.artifacts/deployment/alignment-check.log`和`alignment-build.log`也是如此。在最后一次仅针对测试的测试样例更新之后，又进行了完整的`pnpm check`更新；不过生产环境中的文件字节数并没有发生变化。 |
| 实际运行时的回归分析 | 实际的官方服务、SQLite/DO以及安装的SDK测试涵盖了模型/努力的快照、精确的派生结果、失败的令牌步骤、审批的继续/结果的修复、非唤醒的政策通知、通知/取消、仅限用户的明确批准决策、D1速率限制、官方的Cron/DST、生成的远程契约以及真实的检查点/连接恢复。本地传输/测试样例并不保证提供方的在线执行。 |
| 局部应用 | 在`2026-11-10T05:53:31.737Z`中通过，真正的Workerd，使用明确的`2026-10-30`设置：双标签页模式/计划/模型/权限传播，134个字符的零延迟URL输入/清除功能，108条库存记录和78条活跃人员记录，实际的上游Registry/RemoteAccess提供方，已禁用引导程序，没有解析器，没有浏览器错误，也没有提示或外部请求。公共登录没有私密的RPC/WebSocket功能。`.artifacts/acceptance/local-alignment-final/report.json`；单独命名的陈旧工件文件夹并非当前证据。此套件并未对提供方的凭据/推理功能进行测试。 |
| 官方浏览器中的相关引用内容 | 13个测试样例中的全部78个测试样例都通过了；其中7个测试样例涉及文档预览/认证/浏览器兼容性方面，也通过了。`.artifacts/acceptance/alignment-parity.log`、`alignment-final-parity/`、`alignment-compat.log`、`.artifacts/browser-compat-report.json`。测试样例的范围各不相同；这并非整个产品的100%像素覆盖率测试。 |
| 精确的部署工件 | 326个输出文件，manifest的SHA-256哈希值为`e43b69b90aaa867d9d9ff254495691a1f6d7db070adce9a2c513f0f828ce5ef8`；Worker的哈希值分别为`61b9e84f42dc2148ca492da29864eb4c7bdd31d276cd9538c0e54dbf623193f4`、`.artifacts/deployment/alignment-build.json`、`alignment-output-manifest.json`、`alignment.json`、`deploy-alignment.log`。Cloud兼容性日期仍为`2026-11-06`。 |
| 提供的资产 | 所有已正确部署的登录信息引用，以及所有相关的JS、预加载文件和CSS代码，都与已验证的本地构建结果一致。`.artifacts/deployment/alignment-live-assets.json`。 |
| 现场Host/提供方 | 所有45项检查都在指定的Host版本下通过，处理时间仅为692毫秒。证据见`.artifacts/deployed-acceptance-host-alignment.log`。平台为Flash/off，返回结果为`deepseek-flash`；故意伪造的BYOK导致了一个权威性的失败步骤，且没有任何辅助信息提示，也没有任何平台 fallback机制。这并不能证明有效的BYOK推理是成功的。 |
| 实时浏览器 | 所有六个功能模块都通过了测试：official-ui、approval-ui、schedule-ui、chat-interactions、site-config-ui以及route-address。负责这些界面设计的Host在624毫秒内就匹配到了正确的版本。对于Real Pro/low级别的调用，返回了`deepseek-v4-pro`；请求的设置、实际响应来源以及多步骤的权限管理在重新加载后仍然有效。`.artifacts/acceptance/browser-alignment.log`；控制台/页面/请求的失败断言仍然处于激活状态。 |
| 之前已经损坏的审批文件 | 受影响的会话现在有了实际的工具结果，包括两个已完成的步骤和一个已结束的轮次。只发出了读取请求；模型/工具的执行并未重新启动。原始的执行生命周期、记录ID、使用情况、请求的模型和1轮次/2步骤的计数保持不变。`.artifacts/acceptance/approval-recovery-live.json`。 |
| 关于公共安全和相关主题的直播节目 | 已关闭的注册功能、拒绝使用退役账户、拒绝使用普通账户进行全局插件操作、拒绝处理来自国外的HTTP/WebSocket请求，同时也不再接受与公共许可证相关的通知。仅发布`/api/auth-policy`类型的公开文档，且不存在私有的RPC请求、WebSockets操作或控制台/页面错误的情况。其他类型的文档则被标记为`.artifacts/acceptance/deployed-public/report.json`。 |
| 实时文件/图片 | Ordinary-file acceptance通过了八项检查，仅提交了一个实际模型；完整性、隔离性以及持久性接收/历史记录行为均得到了保障。图像仍然通过两种途径被明确拒绝，且模型调用次数为零，`lastUsed: null`。相关日志文件为`.artifacts/deployed-acceptance-files-alignment.log`和`deployed-acceptance-images-alignment.log`。 |
| 实时品牌/本地化处理 | 已批准会话的英文和中文截图显示了确切的`DshFast`、官方标志，没有侧边栏版本，有活跃的官方侧边栏/权限设置，完成一次操作，涉及1轮次/2个步骤。这两张截图都经过视觉检查，未发现任何错误。`.artifacts/acceptance/online-sidebar/report.json`的设置也保持不变。 |
| 实时连接恢复 | 实际的官方页面在空闲观察了180秒后仍然能够恢复，在自然中断1006之后恢复了控制基线，然后仅关闭自己的五个检查点并经过三秒钟的离线处理后又恢复了正常状态。检查帧数从1增加到2，会话快照从1增加到2，控制基线从2增加到3，工作区基线从1增加到2；渲染的历史记录/模型控制参数以及持久性历史记录/投影哈希值保持不变。没有任何提示/编辑请求出现，用户消息也没有重复，也没有页面错误或业务错误。应用程序在启动过程中只创建了一个空白的生命周期会话。在受控离线阶段，仅保留四个控制台诊断信息，分别是`ERR_INTERNET_DISCONNECTED`、`.artifacts/acceptance/idle-final-official.json`、`.png`和`.log`。 |

这些并行的原始节点接口并没有配备任何监控机制：`session/control`和`session/follow`在大约47秒和99秒时分别被关闭，这一时间点与Cloudflare的`loadShed`记录一致；工作区保持开放状态，SSE继续执行其15秒的监控任务。这些数据被保存在`.artifacts/acceptance/idle-final-node.json`中，同时也会被同步到Tail系统中。所有四条离线控制线都通过了严格的阶段/错误检查机制（原始报告为`idle-final-strict-console.json`）。Tail系统捕获了504条记录，并成功将其删除；相关的诊断过程也已完成。上述页面恢复结果即是最终成果。不过，这并不能保证平台永远不会断开物理连接，也无法确定是否存在特定的CPU/内存问题。

中间阶段`7a4e40b0-df27-4f25-8723-09d6b096ce4d`并未被完全接受：实时审批测试过程中出现了重复出现的SDK步骤问题，而运营商的故障则导致官方流恢复功能缺失。其日志仍保存在`.artifacts/deployment/intermediate-7a4e40b0/`中。同步后的旧版本浏览器/Tail证据显示有一个`loadShed`事件，同时还有1006个接近的事件，但并未确定固定的超时时间或CPU/内存的原因。那些未匹配的事件仍然未被分类处理。没有任何控制台/页面故障检查被放宽。

## 本轮修复前已验证的构建

在更新此表格时，记录命令、测试过的树/构建、环境、输出/成果以及范围。切勿将较旧的测试结果提升为当前构建的版本。本地检查并不意味着要进行生产部署。

| 检查 | 现有证据 | 它所确立的准则/原则 |
| --- | --- | --- |
| `pnpm dsh:verify` | 在最终的本地版本构建中成功通过测试。 | 锁定释放标签，HEAD/树结构，来自官方可靠的来源。 |
| `pnpm check:conformance` | 41个回归测试/负面案例测试已经通过，其中包括对已安装的依赖契约的检查以及其负面情况的处理。 | 那些违反跨平面导入规则、缺失元数据/配置信息、未标记明确的原始副本、违反导出/固定限制的规则、被禁用的重要插件，以及无效的公共文档路径，都未能被成功修复。 |
| `pnpm check:reuse` / `pnpm check:boundaries` / `pnpm check:ui-coverage` / `pnpm check:chat-parity` | 通过数量：391个官方导入文件；44个本地运行/共享/构建相关包；62个用户界面相关文件的声明（其中56个为不变的官方文件，6个则属于可替换的文件）。 | 声明了出口/来源信息以及运行层面的规则。这些声明并不等同于实际渲染或活跃的fiber处理过程。 |
| `pnpm check:types` | 通过：对所有属于123个客户端和63个Worker/Think源文件进行了严格的检查，同时还检查了应用程序运行时的相关设置和Vite配置。报告编号：`.artifacts/typecheck/report.json`。 | 真正的远程声明来自已锁定的官方生成器；依赖声明则由编译器生成。依赖提取使用的是`noCheck`算法，而所有权检查则不使用该算法。这并不属于完整的上游语义检查机制。 |
| Host迁移/执行/设置/上传测试 | 在`pnpm check`环境中成功通过测试，包括执行恢复、正常的上传记录、24小时内的GC操作、真实的Sessions/SQLite上下文错误、原子性并发创建功能，以及真正的DO模式与严格客户端环境下的实时通信功能。 | 实际的本地 Host/SQLite 测试涵盖了接收、范围、回滚/重放/重启、R2/SQL 故障、孤儿进程清理、有限次重试、派生数据的保留以及禁用图像处理等功能。这里并未涉及任何实时提供方的推理过程。 |
| `pnpm check`和`pnpm --dir apps/web build` | 已经上传了最终的统一工作空间版本；Cloudflare的输出文件被保存在apps/web/.cloudflare/output/v0目录下。 | 所需的来源、类型、合规性、安全性、插件组合以及运行时契约检查，在插件组合生成/编译之前进行。 |
| `pnpm acceptance:local` | 在2026-11-09T20:59:35.259Z时成功通过测试。显示器的分辨率为1440×900，延迟为零。输入和输出内容均符合规范，使用英语和中文进行交互。过渡效果处理得当，无需提交任何数据，历史记录保持不变，错误率为零。 | 使用真实的隔离环境，配备 R2/D1 和 Chromium 系统的 Worker；兼容性日期为 `2026-10-30`；没有 AI 提供方或部署的源服务器。同时检查了 108 条库存记录、活跃的 fiber 网络、官方的 shell/settings/schedule 配置以及隔离的公共登录功能。报告编号：`.artifacts/acceptance/previous-35fcd4ce/local-ui/report.json`。 |
| `pnpm acceptance:parity` | 通过：在13个运行器中，共有76个浏览器案例成功锁定版本。报告编号：`apps/web/dist/parity-evidence/*report.json`。 | 22个安排/许可/终端/反馈案例，5个模型键盘，4个管理工具，6条命令，4个目录/预设，4个账户，4个设置导航选项，4个已批准的侧边栏品牌，6个上传/接收功能，4个实际使用的官方SessionReference生命周期案例，4个实际使用的多步骤聊天渲染/重放案例，以及4个快速输入 composer 案例。参考比较和集成/拒绝案例具有各自的范围；并非所有案例都是完整的页面像素比较或真正的Host测试。 |
| `pnpm acceptance:browser-compat` | 通过：7个案例。报告编号：`.artifacts/browser-compat-report.json`。 | 在一个文档预览案例中，实现了对真实PDF/Excel Worker的处理，同时支持捆绑字体、CSV/XLSX格式的文件处理，以及处理无效工作簿的功能；在六个英文/中文登录案例中，实现了实际的插件应用功能，能够控制注册策略的关闭/启用/失败状态，同时具备真实的登录导航功能，并且能够实现正式版与深色/浅色界面的切换，这些功能都经过了验证，确保了 foreground/background 标识的有效性，以及主要的对比度效果。 |
| 此版本的部署工作已经完成。 | 已通过测试：版本为`35fcd4ce-db77-4f48-a8b8-327b69489b5e`；部署方式为`37607b51-68fa-4108-9031-14b08c11c44c`。在`2026-11-09T21:01:33.408025Z`节点上，系统的运行状况良好，流量处理能力达到100%。 | 经过严格验证的预构建包；现有的 Worker/D1/R2 身份信息和认证/加密密钥均被保留。证据如下：`.artifacts/deployment/final.json`、`final-build.json`、`final-output-manifest.json`、`deploy-final.log`。没有进行任何 Git 提交或推送操作。 |
| 依赖关系审计 | 统一根配置完全启用后，`pnpm audit`生产环境运行正常，没有出现任何已知问题。冻结安装模式能够保留所有707种锁定分辨率设置，同时实现了严格的隔离React环境。 | 更好的认证机制：`1.7.18`；范围特定的UUID：`11.1.1`；KaTeX：`0.19.1`；Undici：`7.30.2`。这些修复措施已经生效。系统采用冻结安装方式，实际使用的API以及构建/浏览器方面的检查都通过了。这是当前注册表中的记录，并不能保证不存在未被发现的漏洞。 |
| 部署了公共安全/登录系统 | 在2026-11-09T21:02:24.552Z时，插件组合版本`35fcd4ce-db77-4f48-a8b8-327b69489b5e`已通过验证：注册完成，账户退役，普通账户的插件组合编写被拒绝，来自国外的HTTP/WebSocket请求也被拒绝，所有公告均已完成处理；从浅色模式切换到深色模式后，仍然可以正常使用官方令牌，且控制台/页面的错误为零，同时支持私有的RPC或WebSockets通信。 | 在`.artifacts/acceptance/previous-35fcd4ce/deployed-public/report.json`版本中，实际的JS/React文件哈希值与在`.artifacts/deployment/final-live-assets.json`版本中验证过的文件哈希值完全一致。仅适用于`/api/auth-policy`版本的登录请求。 |
| 已部署的浏览器兼容性检查 | 所有6个脚本都通过了测试，其版本与`35fcd4ce-db77-4f48-a8b8-327b69489b5e`完全一致；包括官方聊天记录、模型/努力程度、审批信息、时间表/模型信息、作曲家菜单/参考资料、网站相关细节以及深层链接等各个方面均符合要求。至于控制台/页面/请求相关的功能方面，仍然处于启用状态。 | `.artifacts/acceptance/browser-final.log`：快速输入URL，无错误；请求的旧模型别名（`deepseek-reasoner`）和选择信息在重新加载后仍然有效；这种旧的检查方法并不能准确反映提供方的实际响应模型；每次输入只进行一次轮次操作，且步骤之间保持稳定且不同。验收会话的完成情况显示，在重新加载前后，每次操作有1轮次/2个步骤，同时还有相关的统计信息。 |
| 部署的 Host/提供方的验收 | 在`35fcd4ce-db77-4f48-a8b8-327b69489b5e`上成功传输；Host的就绪状态在730毫秒内保持不变，相同的接受者所有者。 | `.artifacts/deployed-acceptance-host-final.log`：包含39项检查，涵盖实际提供方/BYOK、队列/恢复、审批、上下文、设置、调度、文件处理、压缩和传输等方面。在推理之前，需要先对DO版本本身进行准备性检查；仅更新Worker是不够的。 |
| 已部署的品牌与本地化策略 | 在`35fcd4ce-db77-4f48-a8b8-327b69489b5e`上通过了测试：实际的英文/中文审批对话显示有官方标志，确切的`DshFast`版本，没有侧边栏版本，活跃的品牌/侧边栏fiber，一次完成，1轮次/2个步骤，且没有任何浏览器错误。两张截图都经过了视觉检查。 | `.artifacts/acceptance/previous-35fcd4ce/online-sidebar/report.json`、`sidebar-en.png`、`sidebar-zh.png`；这些设置的版本信息被保留了下来。 |
| 已部署的文件/图像接收情况 | 已上传完整的`35fcd4ce-db77-4f48-a8b8-327b69489b5e`版本：普通文件，进行了7次检查，提交了1个真实模型；图像文件则没有进行模型调用操作。 | `.artifacts/deployed-acceptance-files-final.log`、`deployed-acceptance-images-final.log`和`.artifacts/acceptance/file-upload-mw9r1qje-5a56cca2.json`：这些文件通过官方的上传/读取工具进行处理。关于失效性/隔离/历史记录/字节完整性方面的处理，这两个图像处理入口点都明确拒绝了无法进行的处理操作。 |

旧的调试日志中记录了不同部署ID下进行的成功探测以及因超时或套接字相关问题导致的失败情况。这些只是历史记录，并不能作为当前问题的诊断依据或最终发布结果。相关的截图仍保存在`docs/evidence/`目录下。

## 发布与升级规则

1. 保持存储身份的稳定性。在升级架构和进行测试时，无需为每个版本创建一个新的所有者命名空间。
2. 运行`pnpm check`，然后构建用于部署的精确树状结构。Web版`build`在编译之前会进行相关检查；而`verify:release`和`deploy`则还需要经过本地浏览器测试以及相关功能的确认验证。
3. 在选定的环境中运行本地浏览器测试和官方参考的测试样例，然后在提供方/实时行为属于范围的情况下运行已部署的测试样例。记录出现的故障及其表面和传输情况；不要将静态的名单检查视为渲染一致性。
4. 在修改上游派生时，需要检查每个派生、导出的源条目、Host映射以及被禁用的能力；只有在经过审核之后，才更新审核提交内容。

请参阅[运行时所有权与限制条件](../runtime-parity.zh.md)，以及用于实现边界的[当前远程映射机制](../typed-remote-mapping.zh.md)]。


## 智能体预设派生包验收（修订 2）

作曲家不再使用自定义的重新实现方式。`@dshfast/client-agent-preset`是官方固定的ui-agent-preset包的一个完整分支：`forkOf`在`66491b05e3f05ad35bcdd4f6cd7ed26041d9e3db`处记录了`packages/client/ui-agent-preset`，采用MIT许可证；活跃的composition行记录了`replaces`和原始自定义设置，而原始的官方行则保留了禁用库存的功能。所有官方的控制器、加载、引入动画、拒绝Toast/dismissRefusal、主视图门控、编码工具效果、引导程序、CSS以及本地化副本都得到了保留；只有Host可用性进行了调整（平台不可用的行显示为中性灰色，真正的负载失败则显示为红色，Cloudflare Think查看器和Creator的不可用原因，以及选择拒绝）。</s1>

本地证据显示：`DSH_LOCAL_COMPATIBILITY_DATE=2026-10-30 pnpm acceptance:local`已通过测试，其中包括真正的五行 composer、en/zh 中的四个声明字节检查、真正的指针/Enter/Space/ArrowDown 操作，以及 Coding Tools 的 false/true 判断、重新加载默认设置和历史记录功能。此外，在 `replaces=@deepseek-ai/dsh-client-ui-agent-preset` 中，派生 fiber 被确认为处于活动状态，而官方的原始版本则处于禁用状态。与奇偶性相关的检查也均通过：`node apps/web/tests/parity/run-host-capabilities.mjs`（6 种情况）和 `node apps/web/tests/parity/run-settings-navigation.mjs`（4 种情况）。本次修订并未进行任何部署操作。

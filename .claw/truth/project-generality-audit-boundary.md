# 通用编辑器的项目归属与知识迁回边界

后续读取优化、依赖加载竞态修复及已激活 v2 前向升级已获批准并交付；后续代次与验证快照见[读取优化与激活边界](./data-loading-candidate-and-v2-forward-upgrade-boundary.md)。受控 authority 交付为全部受保护 root 生成本次 selection，包括 policy 不变的纯前端发布。下文 G3 的 generation 1 是首次激活阶段，不代表当前代次；2026-11-13 普通编辑解耦没有更新 authority，原证明与历史闭锁继续保留。

<!-- document-state: current -->
<!-- state: current -->
## Current behavior

Data Editor 维护 JSON/CSV、声明式 capability/文档合同、关联与嵌套编辑、共享/个人配置分层、自动化、保存并发、发布和历史非重放的通用引擎。项目拥有业务规则、字段、视图、合同声明和设计知识；中立默认不注入项目主键、关联或反向关联，默认测试夹具不从相邻业务项目读取。

### 普通编辑与自动化的当前边界（2026-11-13）

普通启动、服务状态、本机项目 registry、JSON/CSV 手动保存、三类视图配置和名称登记不再依赖 deployment catalog、历史证明或 deployment selection。缺失、空、有效和损坏 authority 的项目均已覆盖隔离 HTTP 保存验收；无需先初始化 authority。普通保存仍执行字段权限、文档合同、ETag/CAS、配置 permit、精确写集、原子落盘和真实写者互斥。固定 authority 命名空间、项目元数据及自定义 runtime 继续排除在普通文档目标之外。

磁盘旧任务仅为证据，不恢复当前执行资格；启动与后台轮询不再恢复重跑旧自动化。接纳进程按规范化物理 root/runId 唯一持有当前资格，覆盖 HTTP、独立 CLI、publication、直接状态写入、最终 commit、父子 run、候选日志复用、artifact 和实际进程启动。旧 runId 不能重新接纳，artifact 当前资格绑定内容摘要，迟到结果不能借新父子关系或旧产物继续写回。

普通文档提交锁内独立检查真实写者：终态结果不等于写入预约已结清，未结清 reservation 与全部 continuation owner 均需核对。身份以 PID 和 creationTime 区分，无法确认存活状态时保守阻塞相关资源，不把旧记录存在本身当作阻塞。历史业务 outcome 不因解除普通保存阻塞改成成功。

deployment authority 继续拥有相关自动化及显式交付管理，原始证明原字节保留；本次代码变化未升级或重签真实 authority，相关自动化可能因交付摘要漂移继续暂停。主服务与 bridge 的受控交付验收必须显式传入 `--deployment-verification`，日常启动不自动进入该维护模式。

实现 owner：`src/ordinary-editing-admission.mjs` 负责普通目标准入；`server.mjs`、`src/configuration-save-service.mjs` 接入文档及配置保存；`src/current-automation-runs.mjs` 负责进程资格、artifact 摘要和写者身份；`src/publication-window-runtime.mjs`、`src/historical-disposition.mjs` 及自动化效果入口消费资格。通用 `src/atomic-file.mjs` 只负责耐久 I/O。

验收快照：最新针对性测试 75/75、authority 管理 26/26、真实主服务/bridge 显式交付验收 1/1，通过 typecheck、build 和 diff 检查。初次全量 1340 项中 1067 通过、273 失败，后续局部修正后未全量复跑，不能表述为全绿，也未完成另一台真实电脑验收。详细证据及剩余测试隔离/旧合同迁移见[实施与验证记录](C:/Code/data-editor/docs/records/2026-11-13-换机直接编辑实施与验证记录.md)。

G3 已激活原生 Profile 目录的 history authority generation 1。证明读取、反别名检查、原 ledger/registration/anchor/evidence、不可变对象和12旧运行闭锁保持；知识迁回不选择或改写任何部署信任源。激活后失败只允许保留最新输入的前向修复，不回滚 catalog 或启用旧 reader。

项目知识的现行规则仍在项目既有 owner；旧来源经对账后保留原字节与历史索引，编辑器侧保留历史入口和通用合同，不再持有另一套 current 业务规则。[项目历史承接索引](C:/Code/Nocturnel/.claw/truth/tech/data-editor/编辑器侧项目知识承接与历史索引.md)记录来源与当前规则的区别；正式迁回完成以具体执行回执和双仓检索验收为准，不以本文或文件存在代替。

## 通用合同与操作边界

- 不把包含项目名的通用事故证据、ETag、fencing、发布窗口或历史保护协议全文迁走。
- 不从旧业务路径、数量、评分、开发状态或历史验收恢复现行项目规则。
- 项目现有共享配置、本机/profile、业务与历史保护原位保留；不移动Claw canonical plan/job，不直接改内部数据库或metadata。
- G4 知识归属与 G5 物理清退、恢复包共享责任分别确认；历史索引不拥有运行闭锁或游戏机制。

## 关键引用

- [通用产品归属与源码仓外生效证明](./adr/project-generality-and-external-deployment-authority.md)
- [部署承接与原始证据](./historical-deployment-successor-and-verification-boundary.md)
- [文档合同与嵌套Schema](C:/Code/data-editor/docs/11_文档合同与嵌套Schema.md)


### G0–G5已完成范围与证据

G0清单核实、G1隔离协议、G2候选接线及CLI隔离修复、G3新209目标正式切换、G4的40内容目标及索引迁回、G5的1文件和2条件空目录清退均已在各自授权范围完成。原207包中止和旧G5漂移拒绝仍是保留的真实历史，不能改成一次成功。

- [G3正式验收](C:/Code/data-editor/.claw/tasks/2026-10-25/G3新209目标正式切换与生产验收/G3正式切换与生产验收报告.md)保留新reader、通用JSON/CSV、CLI及owner恢复证据。
- [G4正式验收](C:/Code/data-editor/.claw/tasks/2026-10-25/G4隔离候选准备与精确执行包冻结/G4-正式迁回验收报告.md)保留双仓原生索引、实际一致备份、通用回归及40后像证据。
- [G5正式回执](C:/Code/data-editor/.claw/tasks/2026-10-25/G5后继候选隔离准备与精确执行包冻结/execution-audit/867f2c5f-3b4a-4f67-b86f-2b896e2f4aa9/result.json)记录后继根47719ba5673148c4f0ab1ed5766fbcc94052a844dc5355ced533afe5f51f2f4c及完整after；恢复未执行。

这些是已存验收快照，不表示本次重跑全部动态测试。原扩大根套件未整体重跑、开服偶发超时根因、既有缺失业务引用和恢复材料跨机器共享/保管责任仍独立保留；本轮文档候选不修复或关闭这些事项。旧冻结包的pending/false不重签，正常活动publication不回退。

<!-- state: history -->
## Evolution history

<!-- dated: 2026-10-25 -->
### 文档收口前的完整来源正文

下列正文保持原句；旧命令、旧数量、旧健康和阶段状态仅作历史，不授予执行或覆盖输入权限。原字节归档由本次manifest绑定。原metadata在展示层中和，避免重新进入current。

<!-- state: history -->
# 通用编辑器的项目归属与知识迁回边界

<!-- 原元数据值 current；原字节见归档 -->
<!-- state: history -->
## Current behavior

Data Editor 维护 JSON/CSV、声明式 capability/文档合同、关联与嵌套编辑、共享/个人配置分层、自动化、保存并发、发布和历史非重放的通用引擎。项目拥有业务规则、字段、视图、合同声明和设计知识；中立默认不注入项目主键、关联或反向关联，默认测试夹具不从相邻业务项目读取。

G3 已激活原生 Profile 目录的 history authority generation 1。证明读取、反别名检查、原 ledger/registration/anchor/evidence、不可变对象和12旧运行闭锁保持；知识迁回不选择或改写任何部署信任源。激活后失败只允许保留最新输入的前向修复，不回滚 catalog 或启用旧 reader。

项目知识的现行规则仍在项目既有 owner；旧来源经对账后保留原字节与历史索引，编辑器侧保留历史入口和通用合同，不再持有另一套 current 业务规则。[项目历史承接索引](C:/Code/Nocturnel/.claw/truth/tech/data-editor/编辑器侧项目知识承接与历史索引.md)记录来源与当前规则的区别；正式迁回完成以具体执行回执和双仓检索验收为准，不以本文或文件存在代替。

<!-- state: history -->
## 通用合同与操作边界

- 不把包含项目名的通用事故证据、ETag、fencing、发布窗口或历史保护协议全文迁走。
- 不从旧业务路径、数量、评分、开发状态或历史验收恢复现行项目规则。
- 项目现有共享配置、本机/profile、业务与历史保护原位保留；不移动Claw canonical plan/job，不直接改内部数据库或metadata。
- G4 知识归属与 G5 物理清退、恢复包共享责任分别确认；历史索引不拥有运行闭锁或游戏机制。

<!-- state: history -->
## 关键引用

- [通用产品归属与源码仓外生效证明](./adr/project-generality-and-external-deployment-authority.md)
- [部署承接与原始证据](./historical-deployment-successor-and-verification-boundary.md)
- [文档合同与嵌套Schema](C:/Code/data-editor/docs/11_文档合同与嵌套Schema.md)

<!-- 原元数据值 history；原字节见归档 -->
<!-- state: history -->
## Evolution history

<!-- dated: 2026-10-25 -->
<!-- state: history -->
### 改造前审计、隔离候选及 G3 正式验收的原有记录

下列内容按其原始阶段阅读，未完成/未创建/待批准等描述不覆盖上方当前归属；旧验收数字不自动成为本轮新验收。



<!-- state: history -->
#### 当前事实

2026-10-25 已按新冻结 209 目标包完成 G3 正式切换与生产验收：正式默认主键、关联和反向关联均为空，正式历史 reader 读取 Profile authority。下列审计项描述 2026-10-24 的改造前状态，不代表当前代码；历史过程保留在各演进节，最新交付与限制见末节。

- `src/relation-defaults.mjs` 的 `defaultPrimaryKeys()`、`defaultRelationConfigs()` 内置 keywords、status_effects、skills、enemies、runes 的文件和业务字段。`src/view-config.mjs` 的 `emptyViewConfig()` 在缺少配置时直接使用这些默认；`normalizeViewConfig()` 对低于当前 `relationsVersion` 的配置合并这些默认。`src/App.tsx` 的初始配置同样调用默认函数。这是运行路径中的隐式业务配置注入，并非仅为测试保留的样例。
- `tests/view-config.test.mjs` 对这些默认值和迁移行为作出断言。因此相关测试通过只能说明当前行为符合既有测试，不能证明新项目配置中立。
- `src/detail/DetailPanel.tsx` 的对象摘要优先选择 `effect_type`、`keyword_id`，元信息包含 `timing`、`name_en` 等字段。该问题属于显示偏好残留，影响不同于业务主键与关系注入。
- `config/historical-disposition-deployment.json` 包含 Nocturnel 的物理项目路径、runtime、anchor 与业务文件。`src/historical-deployment.mjs` 从固定工具交付路径读取它；这属于现存部署实例与工具交付的绑定，不能仅按普通示例配置处理。
- Truth 中仍保留 Nocturnel 设计知识，例如 `traits-class-view-entries-foundation.md`、`nocturnel-skill-budget-model-analysis.md`。此类项目知识混入与运行时代码绑定应分开识别；涉及通用工具合同或跨项目接入证据的文档不能仅凭包含项目名就删除。

<!-- state: history -->
#### 处理边界

中立默认及相应测试由 G2 候选进入 G3 正式交付，所需现有项目配置已核实为显式配置；本轮没有向项目补写业务配置。项目知识归位 G4 和后续清退 G5 仍未完成，不因 G3 验收扩大删除或迁移范围。

历史部署绑定参与运行记录保护，迁出必须一起处理登记状态、校验凭据、原始 evidence 闭包及承接材料，保持历史闭锁和未知业务结果语义。既有约束见 [部署承接 Truth](./historical-deployment-successor-and-verification-boundary.md) 与 [部署承接 ADR](./adr/historical-deployment-successor-evidence-preservation.md)。原审计未选择新来源；后续已采用的归属方向及尚未实施的边界见下节。

<!-- state: history -->
#### 审计验证范围

审计完成了调用链核对与独立复核。原审计报告记录 24 项定向测试通过，并以纯函数复现新项目和旧空配置的默认注入；该数量属于当次验证快照。本次知识整理只核对相关实现与测试断言，没有重跑测试或启动服务，不将静态审计扩签为正式 UI 或生产迁移验收。

<!-- state: history -->
#### G0/G1 历史核实与实验范围

用户已采用归属方向：项目维护业务配置、规则知识和不可变恢复档案；通用编辑器维护引擎及源码仓外的受控生效证明。最初授权仅覆盖 G0/G1；后续已另行授权并完成 G2 候选；原 207 包正式授权及中止不延续为新 209 包许可。固定信任来源合同见 [通用化归属 ADR](./adr/project-generality-and-external-deployment-authority.md)。

G0 核实 9,254 个文件，包含 221 份业务数据、148 份现有开发文档、41 份 receipt 原件与 26 个被 pin 的代码文件；当次完整部署预检通过，12 个旧 run 均为 `HISTORY_RUN_CLOSED`，13 项历史义务均不阻塞。OneFPS 仍依赖 5 个隐式主键和 3 条隐式关联，其对应的 5 个源业务文件不存在；夜曲 10 个既有 `dev_doc` 引用缺少目标，均未自动修复。数量和状态仅代表本次核实快照。

G1 在隔离副本完成固定 Known Folder 定位、严格无环格式、原版 successor 与真实证明原字节链校验，以及首次导入、文件 CAS、中断、重试和效果锁内重读反证；最终 26 项全部通过。实验使用隔离锁 namespace，不是生产候选；完整生产 proof adapter、多入口接线、两份完整 v1 来源的多 root 验证、通用安装宿主定位仍未完成。真实信任目录与项目恢复档案均未创建。

当次末次重读确认 74 项关键原件、代码及 registry 字节一致；活动 publication 状态是正常外部漂移，正式切换应锁内重读，禁止恢复旧快照。47 项拟复制证明源对应 46 个唯一内容对象，原位置均保留；11 份纯项目知识候选及 28 份相关 Truth/ADR 已区分迁回、混合分段、保留与索引更新，尚未迁移或删除。

上述未完成项描述 G1 当时的范围，不代表后续 G2 状态。现有 v1 target policy 不能冒充新 active policy；恢复包共享介质和团队接收责任仍待决定，不自动上传或提交 runtime。

<!-- state: history -->
#### G2 首次冻结与当时的 G3 阻断

G2 在任务普通副本内完成，没有创建 worktree，没有替换正式源码、写真实 Known Folder authority 或项目 provenance 档案。正式 `src/historical-deployment.mjs` 仍读取工具内 v1 配置，正式 `src/relation-defaults.mjs` 仍含原业务默认；候选中的同名模块已分别接到固定 authority snapshot 和空主键/关系默认，旧版本配置保留显式配置、不再补入业务默认。候选对象摘要改用通用标题，四个性能入口改用自有中性 fixture，不读取相邻项目作为默认输入。

候选 `deployment-authority-locator/store/schema/proof` 与离线 CLI 已完成公共 owner 接线：原生定位器校验源码/exe/manifest，按当前账户令牌取得 OS Known Folder；运行时缺 catalog 拒绝且无旧配置回退。原始 origin、当前 v1 source proof 与新 active policy 分层，原 successor、ledger 原字节及 evidence 闭包继续核验；delivery→所有受影响 root 锁内重算完整包、CAS 激活唯一 catalog、保留未选项目与原闭锁集合，效果前锁内重读并拒绝迟到 scope。首次迁移直接激活有保护首代 catalog，不经过空 catalog；`init-empty` 只用于明确全新安装。

完成记录支持：完整保护接线 69/69、原生定位与通用默认等 32/32，以及异步 completion/followup 定向回归、类型检查与构建通过。首次扩大回归为 1,143 项、1,136 通过、7 失败，其中六项已有修正或定向复验；原验证目录 dev 环境差异根因仍未完全定位，未重跑整个修订后的套件至全绿。性能入口可运行不代表性能指标达标。

首次冻结时，真实 Codex CLI 可改写 canonical sentinel 的隔离反证在候选和原版 host 对照均失败，构成当时的 G3 硬门；后续修复与重新冻结见下节。G2 独立终审批准只覆盖候选冻结，不扩大 CLI 隔离保证或正式切换授权。

冻结快照包含 16,397 个候选文件、47 项产品差异及 201 个永久拟写目标（47 product、4 static、75 authority objects、1 catalog、74 provenance），另有 10 个沿用且不替换的 target policy 文件 SHA 前提。443 项生产保护对象核对一致；这些数量属于本次冻结与核验记录，不是已经写入。正式操作须在紧邻激活前再核对这些只读 pins、来源与静默状态；活动 publication 不回退到历史快照。激活后失败保持维护并向前完成，不能回退 selector、启动旧 reader 或恢复业务/runtime 快照。

G4 项目知识归位与 G5 清退未完成；本次仅更新通用产品治理状态，没有迁走或删除项目知识。知识整理只核对现有代码、完成记录和复核证据，没有重跑测试、启动服务或执行切换。

<!-- state: history -->
#### CLI 隔离硬门已关闭，候选重新冻结待正式确认

后续已获授权的修复仍仅在普通候选副本实施。根因是原外部 sentinel 位于系统 TEMP，而 `workspace-write` 默认包含隐式临时写根；普通非 TEMP 外部目标原已拒写。候选 `src/project-skill-host-config.mjs::projectSkillSandboxArgs()` 作为唯一 argv owner，固定组合 `sandbox_workspace_write.exclude_tmpdir_env_var=true` 与 `sandbox_workspace_write.exclude_slash_tmp=true`，保留 `workspace-write`、approval never 和 Windows backend，不改变账户、ACL 或全局配置。不宣称任一单项参数足够。

一次性输入副本允许修改，但修改不自动回拷 canonical；提示文案不再把副本描述为 OS 只读。合法输出和显式 `project-write` 保留。真实 CLI 三场景定向 3/3、根套件再次 3/3，保留实际 command execution、拒写 errno、外部前后 SHA 与合法输出证据，覆盖外部普通/TEMP、路径别名与注入 TMPDIR；显式项目写入走真实 service→native Job→CLI。该资格绑定本次实际 resolver 选中的 CLI 路径、`codex.exe` 与兄弟 `code-mode-host.exe` 摘要；同账户、环境和固定 cwd 的选择或二进制漂移须重新验证冻结，旧二进制仍在不代表资格有效。

扩大根回归首轮 1,224 项中 1,221 通过、3 项开发服务等待超时，原记录保留。将 HTTP 就绪总 deadline 从 15 秒改为 45 秒后，完整生命周期套件 43/43 通过并覆盖全部三项失败；没有重跑整个根套件，不表述为首轮全绿。冷启动实测约 17.71 秒返回 200，未证明具体 cache-key 机制。生产原生 locator 另 2/2、历史保护 69/69、通用自动化 61/61、类型检查和构建通过；635 份候选/实测副本源与测试核对无非预期差异。以上为完成记录及证据快照，本次知识维护未重跑测试。

新冻结记录为 16,399 个候选文件、207 个永久目标、50 项必要 policy pin、73 项 source pin、10 项沿用未替换 target pin，443 个生产保护对象不变。host/config 两个实际执行 owner 纳入必要 policy；旧 v1/source/origin 证明不重签，旧 G2 包保留。架构及独立复核通过，CLI 硬门标记 CLOSED；冻结核验 `candidateVerified=true`、errors 为空，同时 `formalExecutionAllowed=false`，正式切换仍待用户对具体执行包确认。

正式源码仍为原版，真实 authority/provenance 未创建，夜曲业务未修改，G4/G5 未完成。执行前须紧邻维护和激活复验 CLI 选择、摘要、完整来源与目标前像及静默状态；漂移不得通过改 expectedDigest 放行。保留旧来源、唯一 catalog CAS、create-only provenance 与激活后保持维护向前完成的既有合同继续有效，不回退 selector、旧 reader 或业务/runtime/publication 快照。

<!-- state: history -->
#### 原 207 包中止与 Profile 定位修复候选

原 207 包获具体授权后进入维护，重新 prepare 与冻结 bundle 一致；但 LocalAppData 下 authority 在 mkdir 后重定向到 Codex 包 LocalCache，反别名检查拒绝继续。未创建对象或 catalog、未交付产品，原 v1 已恢复。旧失败现场只剩空目录，保留而不迁移、合并或接受为新信任源；“从未创建目录”不再适用于该旧现场。

随后获准的范围是普通候选定位修复、真实创建验证与重新冻结。候选原生 helper 固定读取当前账户 token 的 `FOLDERID_Profile`，JS locator 验证 Profile 根 realpath 身份后拼 `.data-editor/deployment-authority`，当前拟用物理位置为 `C:/Users/lans/.data-editor/deployment-authority`。源码/exe/manifest 认证与 store 读前、mkdir 后反别名检查保留，store/schema/proof/锁核心未改。没有环境、项目或 HTTP 覆盖、旧库扫描或自动迁移。真实工具链与普通 WMI 宿主对照支持 Profile 互读及同锁互斥；包身份 API 返回值或 KnownFolder flags 不能代替实际 I/O 身份验证。

完成记录及独立复核支持原生定位/真实创建 12/12、最终历史保护 69/69、类型检查与构建通过。根套件首轮 1,224 项中 1,223 通过、1 项 READY 行尾比较失败；测试等待器修正后真实 CLI 完整 5/5 闭合该项，未重跑整个修订根套件。637 份候选与实测副本可执行源/测试对应，唯一明确差异为隔离副本的私有 literal locator；原生专项另使用认证候选 helper 与一次性固定后缀。资格覆盖首次受保护导入、跨宿主冷读/同锁、五类 junction 零写入、缓存后别名及实际 mkdir 后重定向拒绝，限已测账户、宿主及文件系统。无法确认自有 worker 退出时保留夹具并报告错误。

新冻结包含 16,401 个候选文件、209 个永久拟写目标（55 product、4 static、75 authority objects、1 catalog、74 provenance）、50 项 policy pin、73 项 source pin、10 项未替换 target pin、443 项保护对象和 7 项 metadata pin。307 个外层交付成员核对无差异；manifest SHA256 为 `aeccf795266999640b4355723db26b554ac46ddcb7e7ad01d9be47f161e7ec7a`，bundle SHA256 为 `6eaf1f2294dc4f171a07bb7cfa31adcdf1e7a1449331b16a17e29e1233e701d3`。这些是待确认包身份，不是已发生写入。新正式 Profile 库及项目 provenance 未创建，旧包与原件保留；原 207 授权不得沿用。

首次 checker 保持全 before 严格准入。若只落 objects 而无 selector，保留 staged，原 v1 完整时可恢复原服务，但不得利用底层幂等跳过首次门或修改前像；须核实现场、另生成精确恢复包，经复核确认再执行。selector 已激活后保持维护并按已确认 before/after CAS 向前补齐；不能确认 catalog 身份或原件时停止并另审恢复包，不回退 selector、旧 reader 或业务/runtime/publication 快照。

收尾记录支持正式 v1 的 8787/8791 健康、12 个旧 run 共 36 项入口仍闭锁、443 保护及业务/历史原件不变，自有临时进程为零且夹具清理，旧空失败现场保留。以上是当次快照；本次知识维护仅核对实现与已有证据，未重跑测试、启动服务或执行正式 postreader。G3 正式执行及生产验收、G4/G5 仍待完成。

<!-- state: history -->
#### G3 新 209 目标正式切换与生产验收已完成

用户对新包另行确认后，维护中重算完整 bundle 与冻结身份一致，再首次激活 `C:/Users/lans/.data-editor/deployment-authority` 的 generation 1。正式 `src/historical-deployment.mjs::readHistoryDeployment()` 已读取 `readAuthoritySnapshot()`，不再加载工具内旧配置；`src/relation-defaults.mjs` 的三个默认函数均返回空对象，标题候选为通用字段。定位、CLI 隐式临时写根排除及通用性能 fixture 一并进入正式交付。

已交付身份：写集 SHA256 `aeccf795266999640b4355723db26b554ac46ddcb7e7ad01d9be47f161e7ec7a`，bundle SHA256 `6eaf1f2294dc4f171a07bb7cfa31adcdf1e7a1449331b16a17e29e1233e701d3`，catalog SHA256 `ac2e09f234c0af42ed2317b786261c7cc9d6a56131888f33bfca1709344635c6`。209 目标包含 55 product（含 3 删除）、4 static、75 authority objects、1 catalog、74 provenance；56 个非删除 product/static 交付并核验新 reader，73 源路径原始副本及 manifest create-only 保存后，才晚清退三份工具旧配置。冻结材料中的历史 pending/false 标记未改写，不能据此否认另行确认后的实际完成状态。

最终核验支持 209 after/delete 零差异、433 份原件原位不变及 10 项声明变化符合写集、73 项原始副本匹配、10 项不替换 pin 保持；221 份夜曲业务 JSON/CSV 与 148 份关联文档未改。12 个旧 run 的普通、恢复及副作用准入共 36 次均拒绝 `HISTORY_RUN_CLOSED`。旧 Local/包重定向失败空目录保留，不迁移、不作为信任源；原 ledger、registration、anchor 与运行证据不改写。

正式验收记录支持四项目共 12 次 HTTP 读取通过，夜曲显式 41 项主键、18 项关联与 18 项反向关联保持；独立私有 registry 的 JSON/CSV 保存重读及 stale ETag 409 通过，通用默认均为空，正式 registry 不变。正式代码真实 CLI 5/5 通过；owner stop/reopen 实测主 PID 更换并健康恢复。最终 `service:finalize` 记录 8787 `/api/health` 为 `{ok:true,bridgePort:8791}`、8791 `/health` 为 `{ok:true}`，正式 URL 为 `http://127.0.0.1:8787/`。这些均为该次验收快照；本次知识整理只核对实现与已存证据，没有重跑测试或操作服务。

首次开服及一次恢复桥启动曾超时，后续同路由与完整恢复链成功；未定位或宣称修复超时根因。临时进程已退出，四个临时/测试证据目录因自动审批 `blocked by policy` 保留，不能表述为全部清理。G4 项目知识迁移、G5 后续清退、恢复包共享责任未因此完成；本轮未 commit/push。selector 已激活，恢复只可保持维护、保留最新业务/runtime/publication，按已确认 before/after CAS 向前补齐或另审前向修复，不回滚 catalog 或启用旧 reader。

# 缓一步 · 项目交接

## 源码修复：步骤确认、本地修订、对话搁置、单实例与网关地址（2026-12-11）

本次提交修正五处会影响记录准确性、数据安全和云端连接的问题。单元与网关测试由 48 项增至 53 项；源码版四组桌面回归、离线与模拟网关及停播复核 51/51 轮通过。修复已包含在重新打包的 0.10.3 便携程序中，构建与复核结果见下节。

- **连点同一按钮不再连跳两步**：`advance()` 在同一动作 600 ms 内不重复生效，并且保存期间不会重入；自评与跳过用重入锁，避免一次活动写入两条自评事件或重算 30 分钟复测时间。[桌面交互](src/app.js)
- **离线（默认）模式的中途调整不再重复已处理步骤**：`localPlan()` 有当前计划时只返回当前及之后的步骤，「请少说一点」「这一步太大」作用在这段切片上；此前从第一步整段重生成，已完成步骤会被当作新步骤塞回计划、当前步回退、三步计划涨成四步。[活动状态机](src/core.js)
- **搁置旧话题时带着任务指令，按指令执行**：「这一步先不管了，帮我缩小一点」不再被当成换话题，任务不会被悄悄暂停、指令也不会丢；真正换话题而暂停任务时，对话状态行会说明已暂停第几步、怎样继续。[对话解析](src/dialogue.js) · [对话界面](src/dialogue-ui.js)
- **单实例与坏档案恢复**：加入 `requestSingleInstanceLock()`，第二个实例退出并把已有窗口带到前面，两个进程不再各写一份内存态互相覆盖；临时文件名带进程号与时间戳；`studio.json` 读不出、不是 JSON、顶层不是对象，或 `records`/`memories` 存在但不是数组（含 `null`）时，先另存为 `studio.json.broken-<时间戳>` 再以空档案启动，启动后提示备份位置，不再直接退出。[Electron 主进程](desktop/main.cjs)
- **网关地址**：空地址、格式错误与明文远程地址给出中文提示；保留用户填写的路径前缀，`https://host/studio` 会请求 `/studio/plan` 而不是 `/plan`。出站请求同时禁止跟随重定向，避免情境原文被转发到 3xx 目标。[网关地址](desktop/gateway-url.cjs)

新增测试覆盖两项本地修订、搁置语句中的活动指令与网关地址拼接；桌面回归把最后一步缩小改为完成后直接进入复测。[核心测试](tests/core.test.js) · [对话测试](tests/dialogue.test.js) · [网关地址测试](tests/gateway-url.test.js)

## Windows 0.10.3 重新打包（2026-12-11）

上述修复已打进新的 0.10.3 便携程序与解包程序：`dist/0.10.3/缓一步 0.10.3.exe`、`dist/0.10.3/win-unpacked/缓一步.exe`，版本号仍为 0.10.3（页脚显示的 0.10.1 是写死的旧文案，属于待修项）。SHA-256 为 `37B334CAE2E605D5AB235ED14BE91DF73282286AEDBDD60F2A31666F97846665`。

本次构建用本机已解包的 Electron 40.10.6 目录打包（`electron-builder --win portable --config.electronDist=node_modules/electron/dist --config.directories.output=dist/0.10.3`），因为 electron-builder 从 GitHub 下载 Electron 时连接超时；首次构建还需把 `winCodeSign-2.6.0.7z` 预放进 `electron-builder` 缓存。

新包复核：53 项单元与网关测试连跑 3 次全过；四组桌面回归连跑 3 次全过；离线与模拟网关及停播复核 51 轮连跑 3 次全过；联网组 61/61 轮（含真实 DeepSeek 四次调用）通过。另加 17 项边界用例：五首曲目与安静模式的真实播放、检测摘要导入与采纳、网关 500 的恢复面板与本地回退、`records:null` 与 `settings:null` 等异常档案、2000 条记录启动与渲染（554 ms / 518 ms）、2000 字符含表情往返、连点跳过与停止、重启后记录完整。`app.asar` 中的主要源码与仓库当前提交逐字节一致。[51 轮验收记录](reports/test-logs/2026-12-11/0.10.3-local-acceptance.json)

## Windows 0.10.3（2026-12-11）

提交 `52e9c51` 更新了正在播放音乐时的归因判断与选项序号处理。48 项单元与网关测试通过。新版解包程序的桌面对话测试验证了用户否认音乐影响时继续倾听、按序号关声后继续计时、改口降低音量以及手动换歌后旧选项失效。正式入口的离线、模拟网关和停播复核共 51/51 轮通过。[逐轮验收记录](reports/test-logs/2026-12-11/0.10.3-local-acceptance.json)

便携程序 `缓一步 0.10.3.exe` 的 SHA-256 为 `0dc1194c5849400bfd0a3206b774eedec248e2d8f76a320a1363a0753e3eda72`（修复前构建，已由上一节的重新打包取代；当前包为 `37B334CA…846665`）。

## Windows 0.10.2 交付（2026-12-09）

源码提交 `ed48413` 包含音乐播放时的选择性询问和 Windows 源码验收入口修复。源码通过语法检查、46 项单元及接口测试；正式入口的停播复核通过 6/6。规划网关随源码运行，使用云端澄清时请重启更新后的网关。

本次使用 Electron 40.10.6 构建 Windows x64 便携程序。单文件 `缓一步 0.10.2.exe` 使用独立测试档案启动，显示「缓一步 · 情绪调节助手」主窗口，关闭后退出码为 0。其 SHA-256 为 `aa32fe73293c5f2e466842e1d357a875974bca5ca927b81d6245d8d10fa61dce`。

同次构建的解包程序通过四组桌面测试以及 22 个情境的 61 轮正式验收（离线 36、模拟网关 9、真实联网 10、停播复核 6）。联网组实际调用 DeepSeek 四次。已核对包内版本及主要桌面源码，`app.asar` 的 SHA-256 为 `c92e652b919cfe229d3cb8a924b2c38d845be580e1aed5e7e1a687a394e1935a`。[逐轮输入、实际回复与播放器状态](reports/test-logs/2026-12-09/0.10.2-packaged-acceptance.json)

## P2-1 桌面验收复跑（2026-12-04）

队友可从仓库根目录运行 `npm run test:acceptance` 验收无需服务商密钥的 51 轮；配置 DeepSeek 后用 `npm run test:acceptance -- all` 验收全部 61 轮。[安装、打包和执行说明](README.md#队友复跑-61-轮桌面验收) · [验收脚本](tests/acceptance-0101.mjs)

本次在同一台 Windows 开发机的独立 Git 检出目录中，从提交 `0abc02a` 重新构建并运行解包版。Node.js 为 24.21.0。Electron 下载遇到网络错误后，依赖仍按锁文件安装，构建复用了本机已安装的同版本 Electron 40.10.6。生成的 `app.asar` 的 SHA-256 为 `9795437f46665498b76519fb63ddd6461b42bb85a45868e008ff73dcb5698900`。

22 个场景的台词和预期动作已与原始验收逐轮对照。离线 36/36、模拟网关 9/9、真实联网 10/10、重复停播 6/6。联网组实际调用 DeepSeek 4 次。停播后同时核对无播放音轨、休息仍在运行、倒计时继续下降。报告中 `calls` 是该轮测试网关向对应模型或模拟服务发起的调用次数。[本次完整报告](reports/test-logs/2026-12-04/p2-1-desktop.json) · [2026-11-28 历史对照](reports/0.10.1-dialogue-acceptance.txt)

## P0-1 中文请求读取（2026-12-04）

网关按收到的原始字节限量，收齐后统一按严格 UTF-8 解码。各接口沿用原字段校验。修订计划里的三项情境文本、反馈、三条偏好、理由和五个步骤，合计最多 11,400 个 UTF-16 代码单元；常见汉字约占 34,200 字节，全部使用 JSON 的 Unicode 转义时可占 68,400 字节，另有字段名和结构。请求体总上限取 96 KiB，超限或编码无效沿用 HTTP 400。

新增测试经真实本机 HTTP 连接发送虚构数据，验证三字节汉字和四字节表情的全部五个内部分块位置、满字段中文计划、恰好上限、多一字节和非法 UTF-8。可运行 `node --test tests/gateway-body.test.js` 复核。[修复前专项结果（3 项失败）](reports/test-logs/2026-12-04/p0-1-before.tap) · [修复后全量回归（44 项通过）](reports/test-logs/2026-12-04/p0-1-after.tap)

## 模型测试工作记录

[逐次日志索引](reports/test-logs/2026-12-03/README.md)汇总模型部署验收、六类对照和五轮纠正复验，附匿名对话、真实回复来源、中间草稿、对应提交以及自动化回归原文。展示测试过程和数量可直接从索引进入，再对照[效果评阅](reports/dialogue-comparison.md)。

## 本机保存开关（2026-12-03）

关闭保存后，即使再次开启，之前确认过的偏好也只在本次会话可见，不参与页面匹配计数或后续规划请求。已用同一编程情境检查页面和本机测试网关收到的请求，确认重新开启后新建并确认的偏好能正常参与规划，退出重启后也只恢复新偏好。

保存范围从开启后新建的活动开始。关闭保存会清空磁盘上的活动和偏好，本次仍可查看。再次开启后，旧活动及其反馈、偏好继续只在本次使用中可见。桌面回归在独立用户目录完成两次活动和偏好记录，核对开启瞬间文件为空，重启后仅恢复开启后新建的那一组。

## SoulChat 2.0 实验入口（2026-12-03）

已扩展至六类、12 组双轮网关对照。运行方法、各组判断和留出情境见[陪聊对照记录](reports/dialogue-comparison.md)。此次 48 轮均取得有效回复，实验分支 24 轮全部标记为 SoulChat。匿名文本已有一次评阅，仍待队友独立评分。

新版桌面在云端聊天中提供本次会话可选的专用模型。开关默认关闭，模型服务在网关侧配置。40 项自动化测试和桌面对话回归通过，已验证桌面显示未配置提示、实际 DeepSeek 回退，以及模拟服务下的独立密钥、专用回复和盲评文件生成。开发机现已部署 Q4_K_M 版 SoulChat 2.0，Intel Arc B390 通过 Vulkan 加载了全部 29 层。健身情境经实际网关耗时约 3 秒。三组双轮对照已生成，实验组六轮均取得专用模型回复，尚未进行人工偏好评分。[配置与对照方法](README.md#soulchat-20-陪聊实验)

## 本次交接进度（2026-11-29）

网关已接入研究资料筛选后的原创中文示范。开发者可复核筛选脚本、抽样方法与泛化用例。部署时拉取本次提交并重启网关；使用 Docker 的队友重新构建镜像即可。桌面便携版继续使用 0.10.1。[陪聊资料与验证记录](reports/support-materials.md)

0.10.1 已完成口语点播、口语同意、实际停播，以及复测中转去听音乐。切换时保留已回答的分数。22 个虚构情景共 61 轮，操作断言由上一版的 50/61 提升至 61/61。钢琴、欢快弹拨和爵士三个会话都核对了「把音乐关了吧」之后的实际音轨与休息计时。[2026-11-28 逐轮复验报告](reports/0.10.1-dialogue-acceptance.txt)

同版还通过 34 项单元与网关测试、4 组桌面回归和 3 个检测摘要导入场景。当前以文字模拟语音输入，支持手动导入检测摘要。真实检测流、上游语音转写的实时对接，以及真人使用后的调节效果验证仍待完成。

当前版本为 **0.10.1**。对话可直接点播本地音乐，未填写活动前自评也能启动活动。上游提供的困扰估计随检测摘要单独展示。对话按用户当前话题提供情绪支持，显式搁置旧任务后可继续聊天，用户说回到原任务时再恢复。桌面可统一选择本机 Serena、共享网关音色或 Windows 中文语音。换机使用 Serena 时，请一并交接独立语音 ZIP。[换机语音步骤](README.md#在另一台-windows-电脑使用-serena)。新增对话式活动选择、过程调整、暂停后回到任务及对话即时复测，操作示例见 [用对话开始调节](README.md#用对话开始调节)。声音休息提供舒缓钢琴、温柔弦乐、欢快弹拨、轻摇律动、梦幻慢拍和安静模式，简短引导默认使用三段带语气指令制作的普通话女声；个性化云端引导仍可在准备时选择。[音频来源与授权](src/media/CREDITS.md)。

以下初次交接和基线报告日期为 2026-11-28，基线应用代码为 [3dc90d5](https://github.com/li-111111/emotion-regulation-studio/tree/3dc90d5cebc2b7f80dd6d9bcbdbdc092248843e1)。首次接手可以先运行桌面程序，按下表走完一个情景，再按负责的模块阅读代码和论文。

## 项目现在能做什么

「缓一步」是检测之后也能独立使用的 Windows 情绪调节助手。用户填写发生了什么、当前感受和希望达到的目标。启用云端后，规划网关向模型请求候选计划，桌面校验计划，等用户确认后执行。活动结束时用户可自评，30 分钟后可在应用内复测。云端和本地保存分别由用户开启。

| 已实现的入口 | 可直接用于交接演示的虚构情景 | 队友应看到什么 |
| --- | --- | --- |
| 主方案 · 任务拆解陪练 | 「明天交实验报告，我一直改格式，结果分析还没开始。」目标是开始一小步。 | 查看计划、确认开始；在云端模式反馈「这一步太大，只想先找到一张图」，查看修订后的任务卡。已完成或跳过的步骤保留。即时反馈问是否更容易开始，稍后复测问后来是否开始。 |
| 主方案 · 声音休息 | 「调试了一个小时，现在只想安静三分钟。」目标是减少打扰。 | 明确要求安静时得到本地安静休息卡。若另选纯音乐，可先试听 5 秒，确认开始后再计时。用户可以关声或停止，结束后按选定目标反馈。 |
| 主方案 · 简短语音引导 | 「快轮到我汇报，注意力一直跑到可能被问的问题上。」目标是把注意力带回眼前。 | 逐段查看或收听指引，重听、跳过或切到文字。复测问继续做事时能否把注意力带回来。 |
| 首选备用方案 · 情绪整理工作台（已实现） | 「汇报时有一题没答上，老师让我补数据来源。我担心老师觉得我准备不足。」目标是理清这件事。 | 进入「整理一下这件事」，分别确认事实和担心。可自己写、请求两种其他理解、保留原想法或跳过。选定「找到该图的数据来源」后，可在复测后把该行动带入新一轮任务拆解，由用户再次确认开始。 |

**检测系统的交接点是本地 JSON 文件。** 用户可手选原项目导出的会话或带有 `fusion_intervals` 的文件检测结果，核对声音和画面观察后决定是否采用。摘要留在本地，感受、目标仍由用户填写。接手时可用仓库自带的演示文件完整走一遍，无需摄像头、麦克风或原检测环境。当前范围也不含 QQ 接入。[演示 JSON](examples/detection-observation.demo.json) · [兼容的上游代码版本](https://github.com/dianxingaoshou/emotion-assistant/tree/8b434246ead9195a6791b426c74558dee2923562)

## 换一台 Windows 电脑怎么运行

1. 用有仓库读取权限的 GitHub 账号克隆工程，安装 Node.js 24 LTS。以下命令在 PowerShell 中执行。

   ```powershell
   git clone https://github.com/li-111111/emotion-regulation-studio.git
   cd emotion-regulation-studio
   npm.cmd ci
   npm.cmd start
   ```

2. 首次演示可直接走本地流程。需要 DeepSeek 时，在项目目录执行 `Copy-Item .env.example .env`（首次配置），在本机编辑器内填写自己的 `MODEL_API_KEY`，核对 `MODEL_BASE_URL` 和 `MODEL_NAME`。交接版本联调用的模型标识为 `deepseek-flash`。在第二个终端执行 `npm.cmd run gateway` 并保持运行。在桌面「连接与隐私」填入 `http://127.0.0.1:8787`，勾选「允许将本次情境、自评、反馈及最多三条相关已确认偏好发送到此网关及模型服务商」，保存设置。网关令牌栏只在网关配置了 `GATEWAY_TOKEN` 时填写相同的令牌。
3. 演示跨重启复测时，在「连接与隐私」单独勾选本机保存。复测入口在「记录与复测」。打包请执行 `npm.cmd run package:win`，生成的 `dist/缓一步 0.10.1.exe` 可供 Windows 离线体验。需要云端时仍需可访问的规划网关。构建目录、本机密钥、个人活动记录和测试档案均不随源码交接。[配置模板](.env.example) · [构建工作流](.github/workflows/ci.yml)

## 接下来维护哪部分代码

| 要定位的问题 | 从这里开始 |
| --- | --- |
| 计划、反馈后改计划、停止和过期响应 | [活动状态机](src/core.js) · [桌面交互](src/app.js) · [云端网关](gateway/server.js) |
| 声音、朗读、某个活动该问哪道复测题 | [本地音频](src/audio.js) · [目标与复测题](src/goals.js) |
| 工作台候选内容、分阶段校验、回退修改 | [工作台数据与校验](src/organizer.js) · [工作台界面](src/organizer-ui.js) · [网关的 /organize](gateway/server.js) |
| 检测摘要、情境偏好、本地数据和授权 | [摘要解析](src/observation.js) · [偏好匹配](src/memory.js) · [Electron 主进程](desktop/main.cjs) |

## 0.4.0 交接基线核查结果

| 范围 | 证据与结果 |
| --- | --- |
| 本轮源码与网关 | `npm.cmd run check` 通过。`npm.cmd test` 共 23 项，全部通过。覆盖计划校验、停止与迟到响应、HTTP 权限、工作台分阶段校验及检测字段过滤。 |
| 本轮 Windows 桌面 | 对 0.4.0 打包目录中的程序运行三组 Electron 端到端测试，全部通过。本机中文语音成功开始播放。覆盖活动反馈与复测、断网恢复、声音试听和重听、检测摘要采用、工作台回退和行动转交。[三组桌面测试命令](package.json) |
| DeepSeek 文本联调 | 本轮复核同一功能版本的既有联调报告。7 次真实模型调用涵盖任务计划、反馈修订、偏好候选、简短引导，以及工作台的事实与想法摘要、其他理解和小行动。另 1 项「只想安静」按设计使用本地休息卡。可用自有密钥执行 `npm.cmd run test:live` 重现，会产生 API 用量。[虚构输入及断言](tests/live.e2e.js) |
| 便携包识别 | 本机交接版本 `缓一步 0.4.0.exe` 的 SHA-256 为 `3776B32AD22C5F4A0EDCF55C381CAEF32CDF36B3E86028F859D3027713E739D4`，供核对同一文件。桌面自动化测试的入口是解包目录中的可执行程序。 |

**仍待验证的两件事。** 云端语音合成需要另配 TTS 服务进行联调。真人使用后能否达到所选目标，也需要自愿试用数据。可以分别统计「后来是否开始了那一小步」「声音打扰有无减少」「能否区分事实和自己的理解」，单列跳过和未复测。当前验收使用虚构情景，验证范围是功能和数据流。

## 论文与项目的对应关系

接手主方案可先读 Nahum-Shani 等，理解何时调整活动及观察什么结果。负责工作台可先读 Sharma 等（CHI 2024），对照用户在每一步如何使用、改写或跳过模型建议。下表保留原文入口，便于写报告时核对。

### 主方案

| 论文 | 在项目中回答的问题 |
| --- | --- |
| Nahum-Shani 等（2018），*Just-in-Time Adaptive Interventions (JITAIs) in Mobile Health*，Annals of Behavioral Medicine。[论文](https://pubmed.ncbi.nlm.nih.gov/27663578/) | 何时调整支持、依据哪些信息、看什么短期结果？可对照需求确认、活动中反馈与目标复测。 |
| Sui 等（2026），*TEA-Bench: A Systematic Benchmarking of Tool-enhanced Emotional Support Dialogue Agent*，ACL。[论文与 PDF](https://aclanthology.org/2026.acl-long.2152/) | 怎样评估会调用工具的情绪支持助手？可分别检查计划是否合适、桌面动作是否执行、结果是否准确反馈。 |
| Amershi 等（2019），*Guidelines for Human-AI Interaction*，CHI。[论文](https://doi.org/10.1145/3290605.3300233) · [作者团队资料](https://www.microsoft.com/en-us/research/project/guidelines-for-human-ai-interaction/overview/) | 如何让用户纠正或退出？可对照编辑步骤、即时停止、云端失败后的恢复选项。 |
| Adiasto 等（2022），*Music listening and stress recovery in healthy individuals*，PLOS ONE。[开放全文](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0270031) | 声音休息如何评估？该音乐聆听综述的总体效果未达显著，项目选曲与个人喜好还需单独评估；可让用户选择安静并反馈被打扰程度。 |
| Gollwitzer 与 Sheeran（2006），*Implementation Intentions and Goal Achievement*，Advances in Experimental Social Psychology。[作者机构页面及 PDF](https://www.socmot.uni-konstanz.de/publications/implementation-intentions-and-goal-achievement-meta-analysis-effects-and-processes) | 如何把意图变成可观察的小行动？可用「打开结果图时，先写下一句观察」说明动作与启动情境。 |

### 首选备用方案 · 情绪整理工作台

| 论文 | 在工作台中对应什么 |
| --- | --- |
| Sharma 等（2024），*Facilitating Self-Guided Mental Health Interventions Through Human-Language Model Interaction: A Case Study of Cognitive Restructuring*，CHI。[正式发表](https://doi.org/10.1145/3613904.3642761) · [开放全文](https://arxiv.org/abs/2310.15461) | 最贴近整体流程。重点阅读分阶段的自助整理、模型何时提供帮助，以及如何记录使用者的体验。 |
| Sharma 等（2023），*Cognitive Reframing of Negative Thoughts through Human-Language Model Interaction*，ACL。[论文与 PDF](https://aclanthology.org/2023.acl-long.555/) | 对照「其他理解」候选，检查建议是否贴合具体事实、是否容易理解、是否保留了用户在意的问题。 |
| Xiao 等（2024），*HealMe: Harnessing Cognitive Reframing in Large Language Models for Psychotherapy*，ACL。[论文与 PDF](https://aclanthology.org/2024.acl-long.93/) | 参考分步探索与重评内容的评估方式。项目的工作台用于日常事件整理，用户可以保留原想法。 |

**检测侧背景另有 1 篇。** Yu 等（2020），*CH-SIMS: A Chinese Multimodal Sentiment Analysis Dataset with Fine-grained Annotation of Modality*，ACL。适合解释摘要为什么分开呈现文字、声音、画面等模态在原研究中的差异；本应用导入时保留声音、画面观察和已有分歧。该文的评估对象是情感识别。[论文与 PDF](https://aclanthology.org/2020.acl-main.343/)

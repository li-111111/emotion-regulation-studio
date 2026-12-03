# DeepSeek 与 SoulChat 测试日志 · 2026-12-03

本页收录开发机保留下来的全部 8 次双模型对照工具输出。其中 7 次真实模型运行共产生 **160 条面向用户的网关回复**，另有 1 次模拟服务运行，共 12 条。下表按每个分支的每个用户回合计一条；同一次回复在匿名文本、来源表和草稿中出现多次，只计一次。五次专项复验重复使用相同的四组情境，以便追踪每次修改的影响。

| 运行（开发机北京时间，取输出文件写入时分） | 原始目录后缀 | 测试目的 | 回合 | 专用分支采用 SoulChat / 回退 | 日志 |
|---|---|---|---:|---:|---|
| 09:26 | 1RHRzo-mock-only | 用模拟服务检查对照工具和盲评文件 | 12 | 模拟服务 | [匿名对话](01-mock/pairs.json) · [分组及草稿](01-mock/key.json) |
| 15:28 | KgxVWx | 本机部署后的三组双轮对照 | 12 | 6 / 0 | [匿名对话](02-deployment/pairs.json) · [分组及草稿](02-deployment/key.json) |
| 20:20 | QPOabm | 六类、十二组基线对照 | 48 | 24 / 0 | [全部逐轮记录](03-comparison/attempts.json) · [匿名对话](03-comparison/pairs.json) · [答案键](03-comparison/key.json) |
| 20:29 | VxxV8u | 第一轮纠正提示；专用回复仍会漏掉新说明 | 20 | 10 / 0 | [逐轮记录](04-correction-prompt/attempts.json) |
| 20:33 | puwukw | 加入纠正句识别与语义核对，检查漏判 | 20 | 8 / 2 | [逐轮记录](05-semantic-check/attempts.json) |
| 20:34 | m0sJtE | 核对候选回复中能支持澄清的具体片段 | 20 | 7 / 3 | [逐轮记录](06-evidence-check/attempts.json) |
| 20:37 | lhb9zs | 进一步检查额外心理归因 | 20 | 8 / 2 | [逐轮记录](07-attribution-check/attempts.json) |
| 20:40 | NxCXFr | 最终专项验收，增加对澄清原文短语的核对 | 20 | 6 / 4 | [逐轮记录](08-final/attempts.json) · [匿名对话](08-final/pairs.json) · [答案键](08-final/key.json) |

## 怎样核查

1. 先看每次运行的 `pairs.json`，每组 A/B 标签单独随机。再看同目录 `key.json`，其中记录分支和生成或复核时的模型输出。每份文件可通过 GitHub 的 History 查看归档版本。
2. 从第三次运行起，`attempts.json` 还保留请求分支、回合、HTTP 状态、动作、来源、用户台词及最终回复。只要一次比较里出现回退，该组就不进入匿名偏好表，但逐轮记录仍可查看。前两次工具尚未写出该文件，来源依据当时工具的成功条件和答案键核对。
3. 要复核“10 组倾向 DeepSeek、2 组持平”，请使用第 3 次运行的原文和[逐组评阅说明](../../dialogue-comparison.md)。这是一次评阅，团队独立评分仍待进行。回退数记录程序选择的路径，不能直接换算成质量得分。
4. [自动化回归原始输出](regression.tap) 是归档时在 `2d42b29` 上重新运行所得，含 41 项测试名称和结果，41 项通过。此次数量与模型回复分开统计。日常使用数据、供应商账单或人工工时不在这些测试记录的范围内。
5. [SHA-256 校验清单](SHA256SUMS) 覆盖全部 22 份原始 JSON 和一份 TAP 日志。可在本目录用 `sha256sum -c SHA256SUMS` 校验。原始 JSON 已逐文件与开发机留存副本比对。

## 对应实现

- [初版双模型对照工具](https://github.com/li-111111/emotion-regulation-studio/commit/dfe703f)和[部署验收](https://github.com/li-111111/emotion-regulation-studio/commit/5a10d6a)对应表中前两次运行。
- [六类对照工具和评阅记录](https://github.com/li-111111/emotion-regulation-studio/commit/7ab8c2e)对应第 3 次。
- [纠正理解专项修正与验收](https://github.com/li-111111/emotion-regulation-studio/commit/2d42b29)对应第 8 次。第 4 至 7 次是在开发中的工作区运行，各自的输出已保留，当时没有逐次提交源码快照。

独立的健康检查和临时单句试发未计入上述 160 条。原始运行没有逐请求计费、耗时或操作者签名字段；本次归档保留现有记录，不追补这些数据。

# a-share-skills

A 股盘后复盘用的 Claude Skill 合集。

## zt-order-replay：涨停顺序回放动画

每天收盘后，把 A 股涨停股和涨幅超过 10% 的个股按封板先后做成回放动画，导出 1920×1080 的 MP4，另附一个能在线播放的 HTML。

画面包括：大盘指数分时、同花顺当日强势概念分时、实时涨停/跌停家数、沪深京全市场量能（对比昨日同一时刻）、焦点个股走势（画到当日首次最高点为止）、封板顺序队列、入选个股墙，片尾是一页当天汇总。

### 目录

| 路径 | 说明 |
|---|---|
| `zt-order-replay/SKILL.md` | Skill 说明：口径、执行步骤、本机渲染方法、踩过的坑 |
| `zt-order-replay/tools/fetch_job.js` | 在浏览器里抓主数据（东财涨停池、新浪涨幅榜、腾讯分时、涨跌停计数、量能） |
| `zt-order-replay/tools/concept_job.js` | 在浏览器里抓同花顺强势概念和概念指数分时 |
| `zt-order-replay/tools/template.html` | 动画模板（纯 Canvas） |
| `zt-order-replay/tools/build_render.js` | 注入数据、用 Playwright 逐帧出图、用 ffmpeg 合成 MP4 |
| `dist/zt-order-replay.skill` | 上面这些文件打成的安装包（zip 格式） |

### 安装

- **Claude 桌面版 / claude.ai**：上传 `dist/zt-order-replay.skill`。
- **Claude Code**：把 `zt-order-replay/` 整个文件夹复制到项目的 `.claude/skills/` 或 `~/.claude/skills/` 下。

装好后说“做今天的涨停回放”即可触发。

### 需要的环境

- 能访问东方财富、新浪、腾讯、同花顺行情接口的浏览器（Skill 里用的是 Claude 内置浏览器）。
- Node.js、ffmpeg、playwright-core 和本机的 Google Chrome（用于渲染 MP4）。
- 腾讯分时只提供最近一个交易日，所以只能在当天收盘后、下个交易日开盘前做，不能补历史日期。

### 说明

- 入选股多时自动加速：每只时长 = min(0.72, max(0.25, 120 / 入选数)) 秒。
- 数据来自上述公开行情页面，仅作盘后复盘回放，**不构成投资建议**。

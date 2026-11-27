---
name: "zt-order-replay"
description: "每日盘后把 A 股涨停及涨幅大于 10% 的个股按封板顺序做成回放动画（大盘分时、概念板块、实时涨跌停数、全市场量能），导出 MP4。用户说“涨停顺序动画/封板回放/做今天的涨停回放”时使用。"
---

# 涨停顺序回放动画（每日）

产出：`zt_anim_YYYYMMDD.mp4`（1920×1080 / 30fps，约 1.5–2 分钟）+ 可在线播放的 HTML artifact，存到用户电脑「~/Desktop/爱量化/涨停回放/YYYYMMDD/」。
工具脚本在「~/Desktop/爱量化/涨停回放/tools/」：
- `fetch_job.js`：浏览器内抓取主数据（个股、指数、实时涨跌停数、全市场量能）
- `concept_job.js`：浏览器内抓取同花顺概念板块并改写数据
- `template.html`：动画模板（纯 Canvas）
- `build_render.js`：注入数据 + Playwright 逐帧渲染 + ffmpeg 合成
- 参考数据：`20261023/zt_20261023_v3.json` 即最终数据格式
- 打包版（.skill / GitHub）在本 Skill 目录的 `tools/` 里自带这四个脚本；电脑上没有「~/Desktop/爱量化/涨停回放/tools/」时，从这里拷过去再用。

先用 TaskCreate 建任务列表：取数 → 概念 → 下载 → 渲染 → 交付。

## 画面结构（常规财经播报风，深蓝底、红涨绿跌，不加水母/粒子等装饰）
- 顶栏：标题、「实时涨停 / 实时跌停」计数框（带当日迷你曲线和峰值）、09:30→15:00 进度条、时钟（跟随当前个股事件时间推进）、已入选计数。
- 左上：大盘指数分时（上证/深证/创业板/科创50 涨跌幅）。
- 左中：概念板块分时（同花顺当日强势概念，按当日涨幅排序，取有入选股的前 8 个；分时用同花顺概念指数）；图例显示排名、当前涨幅、已入选/总入选，当前个股所属概念高亮。
- 左下：全市场量能（沪深京）——今日累计成交额（实线）vs 昨日同一时刻（虚线），读数“今日 / 昨日同期 / 放量或缩量 x%”，底部每分钟成交柱（红 = 高于昨日同分钟）。
- 中上：焦点个股大图——从 09:30 画到当日分时首次最高点的红色上涨过程（亮线和淡色参考线都截止在最高点，不画之后的回落）、涨停价虚线（按该股涨停幅度）、20cm/30cm 股另加金色 +10% 线、最高点标“日内最高”；右上显示“最高点 HH:MM”；标签：连板/几天几板、所属概念；底部收盘涨幅、成交额、最高时间、炸板次数（未封板股显示最高涨幅）。
- 中下：封板顺序队列（最近 11 只：序号、时间、个股、概念、首板/N板/>10%、收盘涨幅）。
- 右：入选个股墙（每只一格、迷你分时同样截止在首次最高点、按概念着色、逐个弹入）。
- 片头 2.5s；片尾 6s 汇总：涨停数、20cm/30cm、连板/最高板、未封板 >10%、10 点前/午后入选、收盘涨停/跌停、盘中跌停峰值及时刻、全市场成交与放缩量、最强方向。
- 页脚注明数据源和口径，并写“仅作复盘回放，非投资建议”。

## 口径
- 入选 = 东财涨停池 ∪ 新浪涨幅榜里收盘涨幅 ≥10% 且不在涨停池的个股；剔除 N 开头新股首日。
- 排序：涨停股用东财首封时间 fbt（秒级）；未封板股用分时里首次 ≥ +10% 的分钟。腾讯分钟标签是该分钟结束时刻（0931 = 09:30–09:31），某一时刻映射到第一个“结束时刻 > 该时刻”的分钟柱。fbt 时刻股价离涨停 >8%（地天板等，东财首封时间不可信）时，改用分时首次触及涨停的分钟。
- 每只时长 SLOT（默认 0.72s，入选股多时自动加速，见下一条）：前 55% 画个股从开盘到当日首次最高点，后 45% 保持终点、时钟平滑推进到下一只的事件时间，指数/板块/量能/涨跌停计数同步画到时钟位置。
- 加速规则（用户 2026-11-27 定）：入选数 N 多时用加速，SLOT = min(0.72, max(0.25, 120/N)) 秒。N ≤ 166 时保持 0.72s（片长约 2 分钟内）；N 在 167–480 之间按 120/N 压缩，把个股段控制在约 2 分钟；N > 480 时用下限 0.25s（如 11/27 入选 714 只，片长 3 分 07 秒）。不用再问用户，交付时说明本次 SLOT 和片长。只改渲染用的副本（把副本 template.html 里 `SLOT=0.72` 换成算出的值，保留两位小数），桌面 tools 里的原模板不动。
- 个股截止点 = 当日分时首次最高点：`peak = p.indexOf(Math.max(...p))`，最高值多次出现取第一次。20cm/30cm 股封板就画到封板那一刻，没封板就画到它当天的最高处，不会停在 +10%。最高时间是独立字段，不改变出场顺序（出场顺序仍按封板/首次站上 +10% 的事件时间）。分钟分时只能定位到分钟，不代表逐笔最高价的精确时刻；分时缺失时不补造最高点。
- 所属概念：同花顺当日强势概念（block_top，按涨停数选出约 20 个）按当日涨幅排序；个股归属它所属（板块涨停名单或同花顺个股概念列表）的强势概念里当日涨幅最高的一个；都不属于时用同花顺涨停原因的第一个概念。
- 实时涨停/跌停：每分钟收盘价 = 腾讯给的涨停价/跌停价（qt[47]/qt[48]）的个股数；剔除 ST、退市整理、N/C 新股；跌停不含北交所（与东财涨停池/跌停池一致）。候选 = 涨停池 ∪ 炸板池 ∪ 跌停池（sort=fund:asc）∪ 新浪涨幅 ≥4.5% ∪ 新浪跌幅 ≤-3%。校验：收盘涨停数 ≈ 涨停池数。
- 全市场量能：腾讯 day/query 的 sh000001（沪市全部）+ sz399001（深市全部）第 4 列累计成交额；北交所分时只有价格和累计成交量（手），逐只按 Δ量×价×100 估算并用新浪 hs_bjs 全日成交额校准（取不到该节点时用东财行业表里 92 开头代码）；昨日同口径。校验：10/23 沪深收盘累计 19,563 亿 = 当日两市成交额，京约 169 亿。
- 焦点图涨停线：30/68 开头 20%、92/8/4 开头 30%、名称含 ST 5%、其余 10%。

## 执行步骤
1. **定日期**：mcp__claude_ai__current_time 换算北京时间，D = 最近一个已收盘交易日。腾讯分时只给最近一个交易日，必须在收盘后、下个交易日开盘前跑；不支持补历史日期，用户要补旧日期时说明这一点。
2. **打开取数页**：云端 shell 和电脑 shell 都连不上行情站，只能用用户电脑的内置浏览器。ToolSearch 一次加载 `mcp__remote-devices__Claude_Browser__` 全部工具。preview_start 打开新浪 JSON 页（不会自动刷新）：
   `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=1&num=5&sort=changepercent&asc=0&node=hs_a`
   不要在东财涨停板页（quote.eastmoney.com/ztb）跑任务：它会自动刷新，window 变量会丢。
3. **主数据**：device_bash `cat ~/mnt/爱量化/涨停回放/tools/fetch_job.js`，去掉行首 // 的注释行、把 `__DATE__` 换成 D，作为 javascript_tool 的 text 执行，立即返回 'started'。之后用 `await new Promise(r=>setTimeout(r,35000)); JSON.stringify(window.ZTJ)` 轮询（单次调用不超过 40 秒；面板隐藏时页面被后台节流，偏慢正常），直到 done:true（约 4–6 分钟）。核对：J.minDate===D、J.n（入选数）、J.limits、J.vol。
4. **概念板块**：同一页执行 `tools/concept_job.js`（读 window.OUT，改写 OUT.s[].ind、OUT.sectors），轮询 `window.CJ` 到 done，核对 J.res.order（前 8 概念及入选数）。
5. **下载（需用户确认）**：在聊天里说明文件名 `zt_D.json`、来源（东财/新浪/腾讯/同花顺）、大约大小（约 250KB），用户同意后执行：
   `const b=new Blob([JSON.stringify(window.OUT)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='zt_'+window.OUT.date+'.json'; document.body.appendChild(a); a.click(); 'downloaded '+b.size`
   首次需 device_request_folder_access 申请 ~/Downloads。内置浏览器有时把文件存成隐藏临时名（`~/Downloads/.XXXX.com.anthropic.claudefordesktop.XXXX`），用 device_bash 在 `~/mnt/Downloads` 里按修改时间和字节数（等于返回的 size）找到它，cp 到 `~/mnt/爱量化/涨停回放/D/zt_D.json`，再用 python 校验：date、s 数量、sectors=8、T=241、extra.ztc/dtc/vol 都在。
6. **搬到云端渲染**：device_stage_files 把 `zt_D.json` 和 tools 下的 template.html、build_render.js 拷进容器，放到同一工作目录。先按 N 算 SLOT（见口径“加速规则”），N > 166 时在这份副本的 template.html 里改 SLOT。
   - 抽帧：`NODE_PATH=$(npm root -g) node build_render.js zt_D.json --frames=60,900,1800,3300`，Read 看图检查文字重叠、概念名、焦点图、片尾汇总。
   - 全量：`NODE_PATH=$(npm root -g) node build_render.js zt_D.json`（约 3,300 帧，3–5 分钟，约 9MB）。超过 30MB 时用 ffmpeg `-crf 26` 再压一遍。
7. **交付**：HTML 发布为新 artifact（build_render.js 已把 <title> 设成“MM.DD 涨停顺序回放”）；SendUserFile 发 MP4；device_commit_files 写到 `~/Desktop/爱量化/涨停回放/D/`（MP4、HTML）。回复只写：入选数（涨停/未封板）、最早/最晚封板、盘中跌停峰值、量能放缩、最强概念前 3、文件位置。

## 本机渲染（在用户 Mac 的 Claude 桌面版 Code 里跑时用这一套，2026-11-27 跑通）
本机能直接读写 `~/Desktop/爱量化/涨停回放/`，不需要 device_bash / device_stage_files / device_commit_files，也不搬到云端。和上面步骤的差别：
- **浏览器工具**：用 `mcp__Claude_Browser__*`（preview_start 打开新浪 JSON 页，javascript_tool 执行脚本），不是 `mcp__remote-devices__…`。
- **准备脚本**：本机 Bash 里 `grep -v '^\s*//' tools/fetch_job.js | sed 's/__DATE__/D/g'` 生成去注释版，存到会话临时目录（scratchpad），再把内容贴进 javascript_tool。concept_job.js 没有 `__DATE__`，直接去注释即可；入选股多（涨停 >300）时把它里面涨停原因的翻页上限 `p<=3` 改成 `p<=6`。
- **找下载文件**：用户同意后执行下载片段，文件会先以隐藏临时名出现在 `~/Downloads`，几秒后自动改名为 `zt_D.json`；用 `ls -la ~/Downloads | grep <size>` 按字节数找，再 cp 到 `~/Desktop/爱量化/涨停回放/D/`，用 python 校验（同第 5 步）。
- **渲染副本**：在 scratchpad 建 `render/` 目录，放三样东西，原 tools 不动：
  - `template.html`：tools 里的模板，按“加速规则”把 `SLOT=0.72` 换成算出的值；
  - `build_render.js`：tools 里的脚本，`require('playwright')` 换成本机 playwright-core 的绝对路径（2026-11-27 在 `~/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core`，可用 `find ~ -maxdepth 6 -type d -name playwright-core -not -path '*/Library/*'` 重新找），`chromium.launch()` 换成 `chromium.launch({channel:'chrome'})`，用本机已装的 Google Chrome，不下载 Playwright 浏览器；
  - `zt_D.json`。
  找不到 playwright-core 时，先在聊天里征得用户同意再 `npm install playwright-core`（属于下载），不要自行安装。
- **抽帧**：在 render 目录里 `node build_render.js zt_D.json --frames=60,<中段>,<后段>,<片尾前>`（总帧数 = (8.5 + N×SLOT)×30），Read 看图检查。
- **全量**：同一命令去掉 `--frames`，用 Bash 的 run_in_background 后台跑，跑完会通知，不要轮询（5,600 帧约 2 分钟）。超过 30MB 时 `ffmpeg -y -v error -i in.mp4 -c:v libx264 -preset veryfast -crf 26 -pix_fmt yuv420p -movflags +faststart out.mp4` 再压一遍（11/27：31.7MB → 21.9MB）。
- **交付**：把 MP4、HTML cp 到 `~/Desktop/爱量化/涨停回放/D/`；Artifact 发布这份 HTML（首次带 icon chart）；SendUserFile 发 MP4。最早/最晚封板用 python 按 fbt 排序从 zt_D.json 里取。
- **核对**：涨停池数可和本地复盘库对照：`sqlite3 -readonly ~/AStockData/db/fupan.db "select count(*) from zt_pool where date='YYYY-MM-DD'"`（11/27 两边都是 417）。

## 踩过的坑
- 东财 push2（clist/trends2/stock/get/slist、概念板块 m:90 t:3）常被限流返回 Failed to fetch 或 502：本流程只用 push2ex（涨停/炸板/跌停池）和 datacenter（行业表）。
- 腾讯 web.ifzq.gtimg.cn 大量请求后会被限流：脚本轮换 ifzq.gtimg.cn / proxy.finance.qq.com/ifzqgtimg / web.ifzq.gtimg.cn，并发 6–8，每个请求带 12 秒超时和 3 次重试。
- 新浪涨幅榜翻页偶发失败：上一页末尾已到 ≈+10% 时可直接停（剩下都是 10cm 涨停，已在涨停池里）。
- 数据完成后脚本同时写 localStorage('zt_OUT_D')；页面若被刷新，用 `window.OUT=JSON.parse(localStorage.getItem('zt_OUT_D'))` 恢复，不必重抓。
- 东财涨停池的 fbt 对地天板不可信（见口径）；东财跌停池默认排序要用 sort=fund:asc。

## 工具缺失时重建要点
- fetch_job.js：涨停池 `https://push2ex.eastmoney.com/getTopicZTPool?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=1000&sort=fbt:asc&date=D`（炸板池 getTopicZBPool、跌停池 getTopicDTPool）；新浪 `getHQNodeData?page=p&num=100&sort=changepercent&asc=0|1&node=hs_a`；腾讯分时 `/appstock/app/minute/query?code=sh600000`（92/8/4 开头 bj，6/9 开头 sh，其余 sz；昨收 qt[sym][4]，涨跌停价 qt[47]/qt[48]），统一成 241 个分钟点（09:30–11:30、13:01–15:00），个股值为相对昨收的 bp 整数；5 日分时 `/appstock/app/day/query?code=`。输出 `window.OUT={date,T,idx:{sh000001,sz399001,sz399006,sh000688:{pre,p}},sectors,s:[{c,sym,n,ind,hy,zt,fbt,lbt,zbc,lbc,pct,amt,tj,pre,p}],extra:{ztc,dtc,vol:{today,yday,ydate}}}`。
- concept_job.js：同花顺 `https://data.10jqka.com.cn/dataapi/limit_up/block_top?filter=HS,GEM2STAR&date=D`（强势概念：code、name、change、limit_up_num、stock_list）、`.../dataapi/limit_up/limit_up_pool?page=p&limit=100&field=199112,10,9001,330323,330324,330325,9002,330329,133971,133970,1968584,3475914,9003,9004&filter=HS,GEM2STAR&order_field=330324&order_type=0&date=D`（reason_type 涨停原因）、`https://basic.10jqka.com.cn/api/stockph/conceptdetail/{code}/`（个股概念 title 列表）、`https://d.10jqka.com.cn/v6/time/bk_{code}/last.js`（JSONP，data = 'hhmm,价,…;'，昨收 pre）。
- template.html：纯 Canvas2D，逻辑 960×540、DPR=2；`renderAt(t)` 只依赖 t；`window.LOOP` 总时长、`window.__ready` 字体就绪；`?capture` 时不跑 requestAnimationFrame；数据占位 `/*__DATA__*/null`。配色：底 #070b14、面板 #0c1322、涨 #ff4d5e、跌 #22c08a、时钟金 #f5c451，概念 8 色。
- build_render.js：注入数据并改 <title>；Playwright（viewport 960×540，`?capture&dpr=2`）逐帧 toDataURL → ffmpeg image2pipe（libx264 veryfast crf22 yuv420p faststart）；`--frames=` 只出抽帧 PNG。

## 注意
- 下载文件每次都要在当次对话里征得用户同意。
- 输出是盘后回放，不是投资建议。
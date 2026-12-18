# 长线视界 · NDX

纳斯达克100指数及全球资产数据可视化平台，面向中文长期投资研究。默认展示纳指100近十年走势。所有计算、图形和 CSV 导出均在本地浏览器完成，无数据库、行情代理、外部字体请求或第三方统计。

## 运行

推荐 Node.js 24 和 Python 3.12。日常构建只需 Node.js，Python 用于本地服务、数据更新及更新器测试。

```sh
npm ci
npm run build
npm run dev
```

访问 http://localhost:3000 ，也可直接打开构建出的 `dist/index.html`。这是一个自包含文件，可在没有网络时使用。修改源码后重新构建并刷新。无须为了构建而下载市场数据。

- 点击资产卡片切换行情。使用日历选日期，鼠标悬停、触摸或聚焦图表后按左右方向键查看报价。支持线性与对数轴、MA50 和 MA200、放大及 CSV 导出。
- 收益日历按自然年和月展示。点击年度卡片回到对应年份的日线，起点包含上年最后一个报价日。
- 回撤分析给出相互独立的回撤事件、谷底与修复日。滚动收益按 1、3、5、10、15、20 年持有期比较。
- 资产对比使用共同报价日。定投支持人民币或美元、买入日期和费率。持有美元的汇率回测仅接收人民币投入。
- 默认深色和红涨绿跌，主题和配色偏好保存在本地。页脚显示快照更新时间。「数据说明」展示逐项最新行情日期、覆盖范围、观测数与来源链接。

## 部署与自动更新

**先核实数据许可。** 当前 HTML 包含全部历史序列，可下载 CSV。静态页面的访问者可以直接取得这些数据。仓库私有不会自动使 Vercel 生产域名私有。启用前请查看下文的授权清单，若仅限自用且相应条款允许，使用本地构建即可。

### Vercel Hobby 一次性配置

1. 在个人 Hobby 团队创建独立的 Other 静态项目，不连接 Git 自动部署。可用官方 CLI 的 `vercel project add` 创建空项目。确认生产域名保护范围与授权匹配。记录团队 ID、项目 ID，并创建仅限该团队的访问令牌。
2. 把代码合入私有仓库默认分支（当前为 `main`）。启用 Actions 和 Issues，检查规则允许工作流写入 `data/prices.json`、创建与评论 Issue。若规则禁止直接提交，先按仓库治理方式调整流程。订阅仓库 Issues，并在 GitHub 通知设置中打开 Actions 失败邮件。
3. 在 GitHub **Settings → Secrets and variables → Actions → Secrets** 中添加 `VERCEL_TOKEN`、`VERCEL_ORG_ID`（团队 ID）和 `VERCEL_PROJECT_ID`。不得写入前端、日志、配置文件或提交历史。
4. 保持 `MARKET_DATA_ENABLED` 未设置，手动运行 **Actions → Refresh market data → Run workflow**。此时仅测试、构建已有快照。确认自动获取、存储、托管和分发权限后，在 **Variables** 中设 `MARKET_DATA_ENABLED=true`，再次手动运行。启用后的手动运行会实际部署到生产环境，即使行情无变化。
5. 在运行日志中确认四份数据的末日和发布结果，核对 Vercel 生产域名页脚时间及「数据说明」的日期。下一交易日检查定时运行、数据提交和新部署。正式运行后修改前端代码，也应手动执行工作流以立即更新。删除变量或设为 `false` 可暂停后续定时更新，不会撤销已发布站点。

[私有仓库与 Hobby 提交作者限制](https://vercel.com/docs/git#using-hobby-teams) 可能拦截机器人触发的 Git 部署。这里在同一工作流中使用 [Vercel CLI](https://vercel.com/docs/cli/global-options) 和 [Build Output API](https://vercel.com/docs/build-output-api) 直接部署校验过的页面，避免依赖第二个 push 事件。仓库的 `vercel.json` 保留独立源码构建支持。不要同时启用第二条自动发布链路。

### 运行、失败与恢复

- 周二至周六 04:37 UTC（北京时间 12:37）读取前一个 UTC 日及以前的日值，执行时间可能因 [Actions 排队](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) 或数据发布延迟而变化。汇率日值通常按周发布。
- 网络和临时服务错误最多请求 4 次，退避 2、8、30 秒，遇到较长限流则停止。拒绝重复、乱序、周末、非正、非有限值和错误日期。检查原始响应长度与时效、历史重叠和新增交易间隔。指数共同覆盖区间的交易日须一致，标普初始归档可比 FRED 多一个尾部观测。
- 纳指、标普、黄金、汇率允许的最大观测年龄分别为 7、7、9、16 天。新增单日变动超过 20%、16%、15%、5% 时分别拦截。历史末日之前 7 天以外的修订禁止自动覆盖，窗口内单日修订超过 0.5% 或修订超过 5 条也须人工复核。阈值可能拦住真实极端行情，不能排除所有小幅错报。
- 四项全部通过才原子替换单个 JSON。无变化时保留更新时间并跳过常规定时提交和部署。测试与构建通过后才提交，普通推送遇到冲突即中止。部署失败等 20 秒重试一次。失败时创建一个 GitHub Issue，后续失败在同一条中评论。取消、平台停调、权限失效或整个任务超时可能无法发出 Issue，需同时关注 Actions 自带通知。
- 若推送成功而部署失败，仓库可能比线上更新。修复后手动重跑，确认生产站点后关闭 Issue。若上游误报，先暂停任务，在修复分支从已核实的 Git 版本恢复 `data/prices.json`，复核原始数据并执行 `npm test` 和 `npm run build`。需要紧急恢复网站时可在 Vercel 回滚至已核实部署。新版本快照含时间字段，恢复旧格式数据需要同步迁移元数据。

### 费用与替代托管

- [Vercel Hobby 条款](https://vercel.com/legal/terms#hobby-plan) 限个人或非商业用途。[Hobby 额度](https://vercel.com/docs/plans/hobby) 包括每月 100 GB 快速数据传输和 100 万 CDN 请求，[每日 100 次部署](https://vercel.com/docs/limits)。当前页面约 1.46 MB，gzip 约 378 KB。站点无函数、数据库或付费插件，正常每月约 22 次定时任务，每次最长 15 分钟。请检查团队和 [GitHub 账户共享额度](https://docs.github.com/en/billing/concepts/product-billing/github-actions)，私人仓库 Actions 超额支出可设置为零。数据许可、流量、令牌续期和接口维护仍有成本风险。
- Cloudflare Pages 可用 Node.js 24、构建命令 `npm run build` 和输出目录 `dist`。改用该平台时应移除工作流中的 Vercel 部署步骤并单独配置发布。单独上传 `dist/index.html` 不会自动联网更新。

## 数据来源和边界

| 资产 | 起始观测日 | 口径和来源 |
| --- | --- | --- |
| NDX | 1985-10-01 | [Nasdaq 经 FRED](https://fred.stlouisfed.org/series/NASDAQ100) 日收盘。1986 年以前和 2002-01-29 由 [Yahoo Finance ^NDX](https://finance.yahoo.com/quote/%5ENDX/history/) 补充 |
| SPX | 1927-12-30 | [S&P DJI 经 FRED](https://fred.stlouisfed.org/series/SP500) 约十年滚动窗口，历史由 [Yahoo Finance ^GSPC](https://finance.yahoo.com/quote/%5EGSPC/history/) 补齐。1957-03-04 正式推出前为前身或回溯数据 |
| 黄金 | 1970-01-02 | [世界黄金协会](https://www.gold.org/goldhub/data/gold-prices) 伦敦黄金 PM 基准价，美元/金衡盎司，含早期定盘价。取 lbma_pm_usd，按年读取以避免长期图表抽样 |
| USD/CNY | 1981-01-02 | [美联储 H.10 经 FRED](https://fred.stlouisfed.org/series/DEXCHUS) 纽约午间买入汇率，每美元折合人民币，日值按周发布 |

首次快照对比了两个指数与 FRED 的相同日期报价。NDX 重合 10,319 天、SPX 重合 2,512 天。两源历史值有差异，重合日采用 FRED。NDX 剔除 1998-07-03、2001-01-01、2019-04-19 休市记录。未对缺失的指数行情做插值。金价与汇率沿用提供方观测日期，原始系列可能含沿用前值的报价。

### 授权和稳定性核查（2026-12-18）

| 来源 | 审核结论 |
| --- | --- |
| [FRED 服务条款](https://fred.stlouisfed.org/legal/) | 公开下载不自动授予第三方数据使用权。图表 CSV 不提供本项目的可用性保证。核实自动访问方式、限额与引用要求，避免高频提取。 |
| [NASDAQ100](https://fred.stlouisfed.org/series/NASDAQ100) | FRED 标注需事先批准。公开展示、导出及历史数据分发须确认 Nasdaq 授权。 |
| [SP500](https://fred.stlouisfed.org/series/SP500) | FRED 仅保留约十年日线。S&P DJI 明确要求复制前取得书面许可，页面列出 index_services@spdji.com。 |
| [Yahoo 历史补录](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) | 自动采集需要事先明确许可，归档接口也有被限流的风险。更新器已移除自动回源和全量重抓，原有历史版本仍需核实权利，删除本地快照无法自动重建。 |
| [世界黄金协会条款](https://www.gold.org/terms-and-conditions) 与 [LBMA](https://www.lbma.org.uk/prices-and-data/lbma-precious-metal-prices) | 协会仅明确允许个人非商业保存、展示和打印，限制抓取和再分发。伦敦基准数据可能还需 IBA 许可。图表接口有抽样和版本变化风险，未取得适用许可前请勿启用自动提取或发布。 |
| [DEXCHUS](https://fred.stlouisfed.org/series/DEXCHUS) | FRED 标为公共领域并请求引用。保留美联储理事会、FRED、序列名和链接。注意周度发布时滞及独立的渠道使用条款。 |

本次核查未取得任何额外授权。要公开运行须取得覆盖自动获取、存储、展示、嵌入完整日线与 CSV 下载的许可，或改用允许这些用途的来源并重新核对口径。关闭 CSV 按钮仍会分发 HTML 内嵌的原始数据。历史表现不代表未来收益。

## 指标约定

- 两个指数均使用价格指数，不计股息与再投资。黄金是定盘价，非期货连续合约。汇率上涨代表美元相对人民币升值。
- 月、年及区间收益使用期末值除以上期末或起始值再减一。第一个没有上期末基准的周期不列收益。快捷区间以目标日或之前的最近报价为基准，自定义区间取范围内首尾报价。未完成的月份或年份按最新值计算。
- 年化收益为价格比的 `365.2425 / 实际自然日数` 次方减一。区间不足 365 天不展示年化。年化波动率为相邻观测简单收益的样本标准差乘以 √252。均线按交易观测数计算。
- 回撤为当日值除以所选区间截至当日最高价减一，重回或超过前高即完成修复。滚动收益以每个结束日向前指定年数的周年日或其之前最后一条观测为起点，样本重叠。
- 跨资产比较取共同日期交集，保留各自报价币种和单位，按起点归一化。不同市场日内定价时刻不一致。人民币估值按当日或之前最近的汇率折算，容忍最多 8 天的间隔，末端不超过最新汇率日，未模拟发布时滞。
- 每月指定日或同月其后第一个观测日买入。费率从投入中扣除，允许零碎份额。盈亏率为期末市值除以累计本金减一。XIRR 以各笔实际出资为负现金流、末日清仓为正现金流，按 365 天折现求根。无税、息、卖出费用、跟踪误差与冲击成本。

## 维护

| 文件 | 职责 |
| --- | --- |
| `data/prices.json` | updatedAt 为 UTC 快照时间，prices 按资产保存日期和价格，初始时间采用原快照首次 Git 入库时间 |
| `scripts/update.py` | 数据获取、合并、异常检测和落盘，使用 Python 标准库 |
| `src/finance.ts` | 日期、收益、回撤、汇率换算与现金流纯函数 |
| `src/chart.ts` | SVG 坐标、图形、鼠标和触摸交互 |
| `src/ui.ts`、`src/app.ts`、`src/style.css` | 资产配置、收益日历、页面状态和主题 |
| `scripts/build.mjs` | 打包脚本、字体、样式和行情，保留图标与字体许可 |

`npm test` 执行公式、历史节点和更新器测试。`npm run test:browser` 使用系统 Chromium 做离线交互及多尺寸检查，默认路径为 `/usr/bin/chromium`，可设置 `CHROMIUM_PATH` 覆盖。增加资产时须补充数据适配、观测验证规则、界面元数据、计价方式、数据说明和测试。

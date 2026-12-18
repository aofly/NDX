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

## 静态部署与自动更新

GitHub Actions 负责更新四项行情、测试和构建。数据有变化且检查通过时，机器人只提交 `data/prices.json`。托管平台通过原生 Git 集成监听 `main`，从同一个提交构建并发布 `dist`。前端改动也走这条路径。构建只读取仓库快照，无须联网获取行情、部署密钥、平台 CLI 或云函数。

### 公开前先确认数据许可

**当前仓库的历史提交、站点 HTML 和 CSV 都能提供完整日线。** 即使关闭更新或下载按钮，公开仓库、预览链接或生产域名也可能构成再分发。非商业用途不自动获得授权。请先核实下方各项条款及历史补录数据的权利，再开放访问或连接会自动发布的托管项目。

如果暂时只能公开代码，可在原仓库保留完整历史，用以下命令导出当前提交的源码，复核后导入**全新仓库**，不带入旧分支、标签或提交历史。

```sh
git archive --format=zip --output=../ndx-source.zip HEAD -- . ':(exclude)data/prices.json'
```

源码包不含完整行情，需自行提供获准使用的同格式 `data/prices.json` 才能构建、测试和增量更新。公开自有代码前另选代码许可，第三方数据和依赖不随代码授权。不要把含受限行情的构建产物附到公开 Release。

### 一次性设置

1. 将审核后的版本合入默认分支 `main`。启用 Actions 和 Issues，确保分支规则允许更新工作流用内置 `GITHUB_TOKEN` 提交行情。工作流只在默认分支运行，不接受 PR 触发。订阅仓库 Issues 和 Actions 失败邮件。
2. 先不设置 `MARKET_DATA_ENABLED`，在 **Actions → Refresh market data → Run workflow** 选 `main`。此时只测试和构建现有快照，不取数、不提交。该开关只控制取数和提交，不控制仓库或站点访问。
3. 获得发布许可后，在下表任选一个平台连接 GitHub 仓库，根目录选仓库根，生产分支选 `main`，开启自动部署。允许 `data/prices.json` 变更触发构建，按授权范围控制分支预览，开启平台部署失败通知。
4. 确认自动获取和存储许可后，在 **Settings → Secrets and variables → Actions → Variables** 设 `MARKET_DATA_ENABLED=true`，手动运行一次。首次有新数据时，在平台核对生产部署的提交 SHA、页脚快照时间和「数据说明」的四项日期。下一次定时运行再检查一次。无变化时不会创建空提交，测试重新发布请在平台重建已有提交。
5. 从旧版迁移时，确认新链路正常后，清理本项目专用的 `VERCEL_TOKEN`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`，并撤销不再使用的专用令牌。不要删除其他项目共用的凭据。

| 托管平台 | 框架预设 | Node.js | 构建命令 | 输出目录 |
| --- | --- | --- | --- | --- |
| [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/git-integration/) | None，选择 Pages 的 Git 集成 | 24，由 `.node-version` 指定 | `npm run build` | `dist` |
| [Vercel](https://vercel.com/docs/git) | Other | 24.x，由 `package.json` 指定 | `npm run build` | `dist` |

保留 `vercel.json` 仅为 Vercel 自动填写上述选项，其他平台无需读取。自定义环境先运行 `npm ci`，安装时需包含开发依赖。GitHub 的[令牌触发限制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)会阻止普通机器人推送递归启动其他 Actions，本项目无需第二个工作流。平台独立接收 Git 事件，仍须实测机器人提交能否触发部署。尤其注意 [Vercel Hobby 的私有仓库作者限制](https://vercel.com/docs/git#deploying-private-git-repositories)。

### 运行、失败与恢复

- 周二至周六 04:37 UTC（北京时间 12:37）读取前一个 UTC 日及以前的日值，执行时间可能因 [Actions 排队](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) 或数据发布延迟而变化。汇率日值通常按周发布。公开仓库连续 60 天没有活动，GitHub 可能停用定时工作流，恢复时在 Actions 中重新启用。
- 网络和临时服务错误最多请求 4 次，退避 2、8、30 秒，遇到较长限流则停止。拒绝重复、乱序、周末、非正、非有限值和错误日期。检查原始响应长度与时效、历史重叠和新增交易间隔。指数共同覆盖区间的交易日须一致，标普初始归档可比 FRED 多一个尾部观测。
- 纳指、标普、黄金、汇率允许的最大观测年龄分别为 7、7、9、16 天。新增单日变动超过 20%、16%、15%、5% 时分别拦截。历史末日之前 7 天以外的修订禁止自动覆盖，窗口内单日修订超过 0.5% 或修订超过 5 条也须人工复核。阈值可能拦住真实极端行情，不能排除所有小幅错报。
- 四项全部通过才原子替换单个 JSON。无变化时保留更新时间。推送遇到冲突即中止，不强推。取数、测试、构建或推送失败时，在 GitHub 创建或续评同一条 Issue。取消、停调、权限失效或超时可能无法发出 Issue。
- Actions 成功不代表生产发布成功。若平台未收到提交，检查 Git 应用权限、生产分支、忽略规则和作者限制。若部署失败，在平台修复并重新部署同一提交。
- 若上游误报，先将更新变量设为 `false`，必要时在平台回滚。通过修复分支从已核实版本恢复 `data/prices.json`，复核后执行 `npm test` 和 `npm run build`，再合入 `main` 并核对生产页面。暂停更新不会撤回已发布的数据。

### 免费额度

[公开仓库标准 GitHub 托管运行器](https://docs.github.com/en/billing/concepts/product-billing/github-actions)免费。每月约 22 次定时检查，每次最多 15 分钟。页面约 1.46 MB，gzip 约 378 KB。[Cloudflare Pages 免费版](https://developers.cloudflare.com/pages/platform/limits/)每月 500 次构建，单文件上限 25 MiB。[Vercel Hobby](https://vercel.com/docs/plans/hobby) 限个人非商业用途，需留意流量、请求和[部署额度](https://vercel.com/docs/limits)。还需计入源码推送、分支预览和重建次数。数据许可费用另计。

## 数据来源和边界

| 资产 | 起始观测日 | 口径和来源 |
| --- | --- | --- |
| NDX | 1985-10-01 | [Nasdaq 经 FRED](https://fred.stlouisfed.org/series/NASDAQ100) 日收盘。1986 年以前和 2002-01-29 由 [Yahoo Finance ^NDX](https://finance.yahoo.com/quote/%5ENDX/history/) 补充 |
| SPX | 1927-12-30 | [S&P DJI 经 FRED](https://fred.stlouisfed.org/series/SP500) 约十年滚动窗口，历史由 [Yahoo Finance ^GSPC](https://finance.yahoo.com/quote/%5EGSPC/history/) 补齐。1957-03-04 正式推出前为前身或回溯数据 |
| 黄金 | 1970-01-02 | [世界黄金协会](https://www.gold.org/goldhub/data/gold-prices) 伦敦黄金 PM 基准价，美元/金衡盎司，含早期定盘价。取 lbma_pm_usd，按年读取以避免长期图表抽样 |
| USD/CNY | 1981-01-02 | [美联储 H.10 经 FRED](https://fred.stlouisfed.org/series/DEXCHUS) 纽约午间买入汇率，每美元折合人民币，日值按周发布 |

首次快照对比了两个指数与 FRED 的相同日期报价。NDX 重合 10,319 天、SPX 重合 2,512 天。两源历史值有差异，重合日采用 FRED。NDX 剔除 1998-07-03、2001-01-01、2019-04-19 休市记录。未对缺失的指数行情做插值。金价与汇率沿用提供方观测日期，原始系列可能含沿用前值的报价。

汇率有变化时，再用[美联储 H.10 官方日汇率包](https://www.federalreserve.gov/datadownload/Choose.aspx?rel=H10)的人民币列 `RXI_N.B.CH` 核对最近 10 个工作日。两个渠道来自同一发布机构，仅能校验传输、口径和发布进度。若日期、数值或文件结构不符，暂停整批提交，等两端同步后重跑。首次复核[美联储历史表](https://www.federalreserve.gov/releases/h10/hist/dat00_ch.htm)的 2000-01-03 至 2026-12-11 共 6,756 个有效报价，与快照逐日一致。

### 授权和稳定性核查（2026-12-18）

| 来源 | 审核结论 |
| --- | --- |
| [FRED 服务条款](https://fred.stlouisfed.org/legal/) | 公开下载不自动授予第三方数据使用权。图表 CSV 不提供本项目的可用性保证。核实自动访问方式、限额与引用要求，避免高频提取。 |
| [NASDAQ100](https://fred.stlouisfed.org/series/NASDAQ100) | FRED 标注需事先批准。公开展示、导出及历史数据分发须确认 Nasdaq 授权。 |
| [SP500](https://fred.stlouisfed.org/series/SP500) | FRED 仅保留约十年日线。S&P DJI 明确要求复制前取得书面许可，页面列出 index_services@spdji.com。 |
| [Yahoo 历史补录](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) | 自动采集需要事先明确许可，归档接口也有被限流的风险。更新器已移除自动回源和全量重抓，原有历史版本仍需核实权利，删除本地快照无法自动重建。 |
| [世界黄金协会条款](https://www.gold.org/terms-and-conditions) 与 [LBMA](https://www.lbma.org.uk/prices-and-data/lbma-precious-metal-prices) | 协会仅明确允许个人非商业保存、展示和打印，限制抓取和再分发。基准数据另需向 [ICE Benchmark Administration](https://www.ice.com/iba/lbma-gold-price) 核实用途及分发许可。图表接口有抽样和版本变化风险，未取得适用许可前请勿启用自动提取或发布。 |
| [DEXCHUS](https://fred.stlouisfed.org/series/DEXCHUS) | FRED 标为公共领域并请求引用。[美联储理事会](https://www.federalreserve.gov/disclaimer.htm)允许复制、分发未另行标注的公开信息。保留美联储理事会、FRED、序列名和链接。注意周度发布时滞及独立的渠道使用条款。 |

尚未核实有可免费再分发、覆盖同等历史且口径相同的两项指数和伦敦黄金 PM 日线。ETF、期货、现货和月均价格会改变回测结果，不作自动替换。若取得授权文件，可将相应取数函数替换为读取同口径文件，继续使用原有日期、重叠区间和修订检查。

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

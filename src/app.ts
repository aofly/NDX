import {
  days,
  last,
  ratio,
  range,
  moving,
  declines,
  stats,
  align,
  rolling,
  simulate,
  inCny,
  type Series,
} from './finance.ts'
import { draw, percent, num, type Chart, type Line } from './chart.ts'
import {
  brand,
  button,
  icon,
  prices,
  keys,
  names,
  titles,
  symbols,
  colors,
  precision,
  cards,
  metrics,
  options,
  returnsView,
  tone,
  type Key,
} from './ui.ts'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const main = $('main'),
  modal = $<HTMLDialogElement>('dialog')
const updatedAt = $('#data').dataset.updated!
const updateTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'medium',
  timeStyle: 'short',
  hour12: false,
}).format(new Date(updatedAt))
const timestamp = `<time datetime="${updatedAt}">数据更新于 ${updateTime}（北京时间）</time>`
const pages = ['市场概览', '收益日历', '回撤分析', '滚动收益', '资产对比', '定投回测']
const ranges: [number, string][] = [
  [1, '1月'],
  [3, '3月'],
  [-1, '今年'],
  [12, '1年'],
  [36, '3年'],
  [60, '5年'],
  [120, '10年'],
  [0, '全部'],
]
const dca = { amount: 1000, day: 1, fee: 0, currency: 'USD' }
let asset: Key = 'NDX',
  page = 0,
  period = 120,
  custom: string[] | undefined,
  log = false,
  expanded = false,
  offset = 0,
  windowYears = 5
let compare: Key[] = ['NDX', 'SPX', 'GOLD']
const averages = new Set<number>()
let chart: Chart | undefined
let source: Series, selection: Series
// Both preferences are applied at the root so existing charts and form state stay intact.
const modes = { theme: ['dark', 'light'], marketColors: ['red-up', 'green-up'] } as const
type Preference = keyof typeof modes
const appearance = document.documentElement.dataset
for (const key of Object.keys(modes) as Preference[]) {
  const [defaultValue, alternate] = modes[key]
  appearance[key] = defaultValue
  try {
    if (localStorage.getItem(key) === alternate) appearance[key] = alternate
  } catch {} // Storage may be disabled for local files.
}
function togglePreference(key: Preference) {
  const [first, second] = modes[key]
  const value = appearance[key] === first ? second : first
  appearance[key] = value
  try {
    localStorage.setItem(key, value)
  } catch {} // Keep the current session usable even when storage is unavailable.
  header()
  $(`[data-do="${key}"]`).focus({ preventScroll: true })
}
function header() {
  const dark = appearance.theme === 'dark'
  const colorLabel =
    appearance.marketColors === 'red-up'
      ? '涨跌配色：当前红涨绿跌，切换为绿涨红跌'
      : '涨跌配色：当前绿涨红跌，切换为红涨绿跌'
  $('header').innerHTML = `<div class="top"><button class="brand" data-go="0">${brand}</button>
    <nav>${pages.map((p, i) => `<button data-go="${i}" ${page === i ? 'aria-current="page"' : ''}>${p}</button>`).join('')}</nav>
    <div class="tools"><button data-do="sources">${icon('Database', 16)}数据说明</button><em></em>
      <div class="preferences">
        ${button('marketColors', colorLabel, 'marketColors')}
        ${button('theme', dark ? '浅色主题' : '深色主题', dark ? 'Sun' : 'Moon')}
      </div>
    </div></div>`
  const current = $('nav [aria-current]'),
    nav = $('nav')
  nav.scrollLeft = current.offsetLeft - nav.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2
}
function navigate(i: number, target?: string) {
  if (page !== i) {
    custom = undefined
    period = i === 2 || i === 3 ? 0 : 120
  }
  page = i
  if (page === 4 && !compare.includes(asset)) compare = [asset, ...compare]
  if (page === 5 && asset === 'CNY') dca.currency = 'CNY'
  expanded = false
  render()
  if (target) $('#' + target).scrollIntoView({ block: 'start' })
  else window.scrollTo(0, 0)
}
function dateBar() {
  return `<div class="periods">${ranges.map(([m, v]) => `<button class="${!custom && period === m ? 'active' : ''}" data-range="${m}">${v}</button>`).join('')}
    <button class="calendar ${custom ? 'active' : ''}" data-do="dates" aria-label="自定义日期" title="${selection[0][0]} 至 ${last(selection)[0]} · 自定义日期">${icon('CalendarDays', 17)}</button></div>`
}
function plot(spec: Chart, extra = '') {
  chart = spec
  const legend = (extra ? spec.lines.slice(0, 1) : spec.lines)
    .map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`)
    .join('')
  return `<div class="plot-tools"><div class="lines">${legend}${extra}</div>
   <div class="actions">${page === 0 ? `<div class="scale"><button data-do="linear" class="${log ? '' : 'on'}">线性</button><button data-do="log" class="${log ? 'on' : ''}">对数</button></div><em></em>` : ''}
   ${button('csv', '下载图表数据 CSV', 'Download')}${button('expand', expanded ? '退出全屏' : '放大图表', expanded ? 'Minimize2' : 'Maximize2')}</div></div>
   <div id="chart" role="img" tabindex="0" aria-label="${spec.lines.map((l) => l.name).join('、')}，使用左右方向键查看数值"></div>`
}
function plotHeader(title: string, sub: string) {
  return `<div class="plot-head"><div class="heading"><h1>${title}</h1><span class="sub">${sub}</span></div>${dateBar()}</div>`
}
const positive = (label: string, v: number): [string, string, string] => [label, percent(v), tone(v)]
function historyChart() {
  const s = stats(selection),
    n = precision(asset)
  const lines: Line[] = [
    {
      name: asset === 'GOLD' ? '金价 (美元/盎司)' : asset === 'CNY' ? '汇率' : '收盘价',
      color: 'var(--blue)',
      rows: selection,
    },
  ]
  const extra = [50, 200]
    .map((v, i) => {
      const color = ['#edac40', '#ab8afa'][i]
      if (averages.has(v)) {
        const data = moving(source, v).filter(([d]) => d >= selection[0][0] && d <= last(selection)[0])
        lines.push({ name: 'MA' + v, rows: data, color })
      }
      return `<button data-ma="${v}" aria-pressed="${averages.has(v)}" title="${v} 日简单移动平均线" style="--ma:${color}"><b>${averages.has(v) ? icon('Check', 11) : ''}</b>MA${v}</button>`
    })
    .join('')
  const chartArea = plot({ lines, log, tag: true, fill: true, precision: n }, extra)
  return `<section class="plot">${plotHeader(titles[asset], custom ? selection[0][0] + ' 至 ' + last(selection)[0] : '<span class="badge">' + symbols[asset] + '</span>')}
   ${chartArea}
   ${metrics([positive('区间收益', s.total), positive('年化收益', s.cagr), positive('最大回撤', s.dd), ['年化波动率', percent(s.vol, 2, false)], ['区间最高', num(s.high, n)], ['区间最低', num(s.low, n)]])}
  </section>`
}
function dataTable(headers: string[], body: string[][]) {
  return `<div class="scroll"><table><thead><tr>${headers.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>${body.map((row) => '<tr>' + row.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
}
const pctCell = (v: number) => `<span class="${tone(v)}">${percent(v)}</span>`
function drawdown() {
  const { curve, episodes, worst } = declines(selection)
  const latest = last(curve)[1],
    worstPeriod = episodes[0]
  const rows = episodes
    .slice(0, 20)
    .map((e) => [
      e.start,
      e.bottom,
      pctCell(e.depth),
      e.end || '区间内未修复',
      String(days(e.start, e.bottom)),
      e.end ? String(days(e.bottom, e.end)) : '—',
    ])
  return `<section class="plot">${plotHeader('历史回撤', names[asset])}
   ${plot({ lines: [{ name: '相对区间峰值', color: 'var(--down)', rows: curve }], pct: true, zero: true, fill: true })}
   ${metrics([positive('最大回撤', worst), positive('期末回撤', latest), ['最深回撤谷底', worstPeriod?.bottom || '—'], ['重回前高', worstPeriod ? worstPeriod.end || '尚未修复' : '—']])}</section>
   <section><h2>回撤事件 <small>按幅度排序 · 最深 20 次</small></h2>
   ${rows.length ? dataTable(['前高日期', '谷底日期', '最大回撤', '修复日期', '下跌天数', '修复天数'], rows) : '<p>所选区间未发生回撤。</p>'}
   <p>从所选区间首日重新跟踪峰值。一次回撤从前高延续到首次收复前高，修复天数从谷底起算，均为自然日。</p></section>`
}
function rollView() {
  const curve = rolling(source, windowYears).filter(([d]) => d >= selection[0][0] && d <= last(selection)[0])
  const buttons = [1, 3, 5, 10, 15, 20]
    .map((n) => `<button data-window="${n}" class="${windowYears === n ? 'active' : ''}">${n}年</button>`)
    .join('')
  const head = plotHeader('滚动收益', names[asset]) + `<div class="periods windows">持有期 ${buttons}</div>`
  if (curve.length < 2)
    return (
      '<section class="plot">' +
      head +
      '<p>所选结束日期之前没有足够的历史记录，请缩短持有期或更换日期。</p></section>'
    )
  const vs = curve.map((r) => r[1]).sort((a, b) => a - b),
    n = vs.length
  return `<section class="plot">${head}
    ${plot({ lines: [{ name: windowYears + ' 年滚动年化收益', color: 'var(--blue)', rows: curve }], pct: true, zero: true })}
    ${metrics([positive('期末年化', last(curve)[1]), positive('最低年化', vs[0]), positive('中位数', (vs[Math.floor((n - 1) / 2)] + vs[Math.floor(n / 2)]) / 2), positive('最高年化', last(vs)), ['正收益占比', percent(vs.filter((v) => v > 0).length / n, 2, false)]])}</section>
    <section><h2>持有期分布</h2>${dataTable(
      ['持有期', '样本数', '最低年化', '平均年化', '最高年化', '正收益占比'],
      [1, 3, 5, 10, 15, 20].map((y) => {
        const v = rolling(source, y)
          .filter(([d]) => d >= selection[0][0] && d <= last(selection)[0])
          .map((r) => r[1])
        return v.length
          ? [
              y + ' 年',
              num(v.length, 0),
              pctCell(Math.min(...v)),
              pctCell(v.reduce((a, b) => a + b) / v.length),
              pctCell(Math.max(...v)),
              percent(v.filter((a) => a > 0).length / v.length, 2, false),
            ]
          : [y + ' 年', '0', '—', '—', '—', '—']
      }),
    )}<p>横轴是持有结束日。每个报价日向前查找指定年数，以周年日或此前最近的报价为起点。相邻样本相互重叠，历史占比不代表未来概率。</p></section>`
}
function comparison() {
  const sets = align(compare.map((k) => prices[k])).map((rs) =>
    rs.filter(([d]) => d >= selection[0][0] && d <= last(selection)[0]),
  )
  const lines = sets.map((rs, i) => ({
    name: names[compare[i]],
    color: colors[compare[i]],
    rows: rs.map(([d, v]): [string, number] => [d, ratio(rs[0][1], v)]),
  }))
  const rows = sets.map((rs, i) => {
    const s = stats(rs)
    return [
      lines[i].name,
      num(rs[0][1], precision(compare[i])),
      num(last(rs)[1], precision(compare[i])),
      pctCell(s.total),
      pctCell(s.cagr),
      pctCell(s.dd),
      percent(s.vol, 2, false),
    ]
  })
  return `<section class="plot">${plotHeader('资产对比', '累计收益')}${plot({ lines, pct: true, zero: true })}</section>
    <section><h2>区间表现</h2>${dataTable(['资产', '起始值', '结束值', '累计收益', '年化收益', '最大回撤', '年化波动率'], rows)}
    <p>仅使用勾选资产均有报价的日期，同日起点归零。黄金以美元计价，美元兑人民币上升代表美元升值。各市场报价时点不同。</p></section>`
}
function backtest() {
  const sim = simulate(selection, dca.amount, dca.day, dca.fee / 100)
  const form = `<section class="form"><form id="invest">
   <label>每月投入<input type="number" min="1" max="100000000" step=".01" name="amount" value="${dca.amount}" required></label>
   <label>投入币种<select name="currency">${options(asset === 'CNY' ? { CNY: '人民币 CNY' } : { USD: '美元 USD', CNY: '人民币 CNY' }, dca.currency)}</select></label>
   <label>每月定投日<select name="day">${options(Object.fromEntries(Array.from({ length: 28 }, (_, i) => [i + 1, i + 1 + ' 日'])), dca.day)}</select></label>
   <label>买入费率 (%)<input type="number" name="fee" step=".001" min="0" max="10" value="${dca.fee}" required></label><button class="primary">开始回测</button></form></section>`
  const head = plotHeader('定投回测', names[asset])
  if (sim.value.length < 2)
    return form + '<section class="plot">' + head + '<p>区间内可投资日期不足，请扩大日期范围。</p></section>'
  const final = last(sim.value)[1],
    units = dca.currency === 'USD' ? '$' : '¥'
  const cash = (v: number) => units + num(v)
  return (
    form +
    `<section class="plot">${head}
   ${plot({
     lines: [
       { name: '持仓市值 (' + dca.currency + ')', color: 'var(--blue)', rows: sim.value },
       { name: '累计投入', color: '#ecac4b', rows: sim.cost, dash: true },
     ],
     fill: true,
   })}
   ${metrics([['投入次数', String(sim.buys.length)], ['累计投入', cash(sim.paid)], ['期末市值', cash(final)], positive('累计盈亏率', ratio(sim.paid, final)), positive('资金加权年化 XIRR', days(sim.buys[0][0], last(sim.value)[0]) >= 365 ? sim.irr : NaN)])}</section>
   <section><h2>回测假设</h2><p>每月指定日或当月其后首个报价日按当日价格买入，首笔为 ${sim.buys[0][0]}。每笔从本金扣除 ${dca.fee}% 费用，允许零碎份额，不含股息、税费、利息、卖出费用及跟踪误差。年化按实际现金流和 365 天计，持有不足一年不显示。</p>
   <p>${asset === 'CNY' ? '汇率回测模拟人民币按报价兑换美元并持有，按人民币估值。' : dca.currency === 'CNY' ? '采用同日或此前最近的美元兑人民币观测值折算，不模拟数据发布滞后，区间截至最后一笔汇率数据。' : '以美元估值，不计汇兑成本。'} 指数只用于模拟，实际基金收益可能不同。</p></section>`
  )
}
function render() {
  observer.disconnect()
  chart = undefined
  header()
  document.body.classList.toggle('expanded', expanded)
  source = page === 4 ? align(compare.map((k) => prices[k]))[0] : prices[asset]
  if (page === 5 && dca.currency === 'CNY' && asset !== 'CNY') source = inCny(source, prices.CNY)
  selection = range(source, period, custom)
  if (selection.length < 2) {
    custom = undefined
    period = 0
    selection = source
  }
  const summary =
    page === 0
      ? cards(asset)
      : `<div class="choices">${keys
          .map((k) => {
            const selected = page === 4 ? compare.includes(k) : asset === k
            return `<button data-asset="${k}" class="${selected ? 'active' : ''}" aria-pressed="${selected}">${page === 4 && selected ? icon('Check', 15) : ''}${names[k]}</button>`
          })
          .join('')}${page === 4 ? '<small>选择至少两项</small>' : ''}</div>`
  const date = last(prices[asset])[0]
  const stale = days(date, new Date().toISOString().slice(0, 10)) > (asset === 'CNY' ? 16 : 9)
  const hint =
    page === 0 || page === 1
      ? `<span class="asof ${stale ? 'stale' : ''}"><i></i>${stale ? '快照待更新 · ' : ''}数据截至 ${date}</span>`
      : `<span class="asof">${selection[0][0]} 至 ${last(selection)[0]}</span>`
  const body = [
    () => historyChart() + returnsView(asset, false, offset),
    () => returnsView(asset, true, 0),
    drawdown,
    rollView,
    comparison,
    backtest,
  ][page]()
  main.innerHTML = `<div class="overview"><h1>${page === 0 ? '市场概览' : pages[page]}</h1>${hint}</div>${summary}${body}`
  $('footer').innerHTML =
    `<span>长线视界 · 历史表现不代表未来收益</span>${timestamp}<button data-do="sources">${icon('Info', 15)} 数据来源与计算口径</button>`
  if (chart) observer.observe($('#chart'))
}
const observer = new ResizeObserver((entries) => {
  for (const { target } of entries) if (target.isConnected && chart) draw(target as HTMLElement, chart)
})
function dialog(title: string, content: string) {
  modal.innerHTML = `<div class="heading"><h2>${title}</h2>${button('close', '关闭', 'X')}</div>${content}`
  modal.showModal()
}
function sources() {
  const link = (href: string, label: string) =>
    `<a target="_blank" rel="noreferrer" href="${href}">${label} ${icon('ExternalLink', 13)}</a>`
  const fred = (s: string) => link('https://fred.stlouisfed.org/series/' + s, 'FRED · ' + s)
  const yahoo = (s: string) => link('https://finance.yahoo.com/quote/%5E' + s + '/history/', 'Yahoo Finance')
  const info = {
    NDX:
      fred('NASDAQ100') +
      ' · 1986 年以前及 2002-01-29 缺值由 ' +
      yahoo('NDX') +
      ' 补录。剔除三个休市日的重复报价。',
    SPX:
      fred('SP500') +
      ' 与 ' +
      yahoo('GSPC') +
      '。重叠时采用 FRED。1957-03-04 正式发布以前为前身或历史回溯序列。',
    GOLD:
      link('https://www.gold.org/goldhub/data/gold-prices', '世界黄金协会') +
      ' · 伦敦黄金 PM 基准价，美元/金衡盎司，含早期伦敦定盘价。',
    CNY:
      fred('DEXCHUS') +
      ' · 美联储 H.10，美国联邦储备委员会，纽约午间每美元可兑换的人民币，周度发布日值。早期存在汇率制度变化。',
  }
  dialog(
    '数据来源与计算口径',
    `<div class="info"><p>${timestamp}。此时间记录整份快照上次发生变化的时刻。各资产的最新行情日期以数据源的观测日为准，非实时行情。卡片展示最近两个报价日的涨跌和近 60 个报价日的走势。</p>
    ${keys.map((k) => `<h3>${titles[k]} · ${symbols[k]}</h3><small>最新行情 ${last(prices[k])[0]} · 始于 ${prices[k][0][0]} · ${num(prices[k].length, 0)} 条</small><p>${info[k]}</p>`).join('')}
    <h3>收益与风险</h3><p>指数为价格指数，不含股息再投资。区间收益 = 期末价格 ÷ 期初价格 − 1。年化收益按实际天数折算复合增长率，每年 365.2425 天，少于 365 天显示 —。年化波动率为日简单收益样本标准差 × √252。</p>
    <p>快捷区间向前取最近报价，自选日期取范围内首末报价。最大回撤为区间内相对前期最高价的最大跌幅。MA50 与 MA200 按最近 50 或 200 个观测值计算简单平均。</p>
    <p>收益日历按相邻年末或月末报价计算，不受图表所选区间影响。未结束的年、月截至最新观测日，首个缺少上期基准的周期留空。图片与指标均来自同一份日线快照。</p>
    <p>仅供个人研究，不构成投资建议。数据权利归原提供方，公开展示或再分发前请核实相应许可。</p></div>`,
  )
}
function pickDates() {
  const input = (name: string, title: string, val: string) =>
    `<label>${title}<input required type="date" name="${name}" min="${source[0][0]}" max="${last(source)[0]}" value="${val}"></label>`
  dialog(
    '自定义区间',
    `<form id="dates">${input('a', '开始日期', selection[0][0])}${input('b', '结束日期', last(selection)[0])}<p role="alert"></p><button class="primary">应用日期</button></form>`,
  )
}
function download() {
  if (!chart) return
  const { lines, pct } = chart,
    maps = lines.map((l) => new Map(l.rows))
  const csv = [
    ['日期', ...lines.map((l) => l.name + (pct ? ' (%)' : ''))].join(','),
    ...lines[0].rows.map(([d]) =>
      [d, ...maps.map((m) => (m.has(d) ? +(m.get(d)! * (pct ? 100 : 1)).toFixed(8) : ''))].join(','),
    ),
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  a.download =
    (page === 4 ? compare.join('-') : asset) + '-' + pages[page] + '-' + last(selection)[0] + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const form = e.target as HTMLFormElement,
    fields = Object.fromEntries(new FormData(form)) as Record<string, string>
  if (form.id === 'dates') {
    const dates = [fields.a, fields.b]
    if (range(source, 0, dates).length < 2) {
      $('dialog p').textContent = '请按先后顺序选择包含至少两个报价日的区间。'
      return
    }
    custom = dates
    modal.close()
  } else {
    if (asset === 'CNY' && fields.currency === 'USD') {
      dialog('币种提示', '<p>美元兑人民币回测需以人民币投入，买入并持有美元。</p>')
      return
    }
    if (dca.currency !== fields.currency) custom = undefined
    Object.assign(dca, {
      amount: +fields.amount,
      fee: +fields.fee,
      day: +fields.day,
      currency: fields.currency,
    })
  }
  render()
})
document.addEventListener('click', (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close()
  }
  const btn = (e.target as Element).closest('button')
  if (!btn || btn.closest('form')) return
  const a = btn.dataset,
    k = a.asset as Key
  if (a.go !== undefined) {
    if (+a.go === page && a.target) {
      $('#' + a.target).scrollIntoView()
      return
    }
    navigate(+a.go, a.target)
    return
  }
  if (k) {
    if (page === 4) {
      if (compare.includes(k) && compare.length === 2) {
        dialog('资产对比', '<p>至少保留两项资产。可先加入另一项，再取消当前项。</p>')
        return
      }
      compare = compare.includes(k) ? compare.filter((x) => x !== k) : [...compare, k]
    } else {
      asset = k
      if (k === 'CNY') dca.currency = 'CNY'
    }
    offset = 0
    custom = undefined
  }
  if (a.range !== undefined) {
    if (range(source, +a.range).length < 2) {
      dialog('区间提示', '<p>区间内报价不足两条，请选择更长的时间范围。</p>')
      return
    }
    period = +a.range
    custom = undefined
  }
  if (a.window) windowYears = +a.window
  if (a.year) {
    page = 0
    custom = [+a.year - 1 + '-12-31', a.year + '-12-31']
    custom[0] = prices[asset].filter(([d]) => d <= custom![0]).at(-1)![0]
    window.scrollTo(0, 0)
  }
  if (a.ma) {
    if (averages.has(+a.ma)) averages.delete(+a.ma)
    else averages.add(+a.ma)
  }
  switch (a.do) {
    case 'theme':
    case 'marketColors':
      togglePreference(a.do)
      return
    case 'close':
      modal.close()
      return
    case 'dates':
      pickDates()
      return
    case 'sources':
      sources()
      return
    case 'csv':
      download()
      return
    case 'expand':
      expanded = !expanded
      break
    case 'linear':
      log = false
      break
    case 'log':
      log = true
      break
    case 'older':
      offset += 6
      if (offset >= +last(source)[0].slice(0, 4) - +source[0][0].slice(0, 4)) offset = 0
      break
    case 'newer':
      offset = offset
        ? offset - 6
        : Math.floor((+last(source)[0].slice(0, 4) - +source[0][0].slice(0, 4) - 1) / 6) * 6
      break
  }
  render()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && expanded && !modal.open) {
    expanded = false
    render()
  }
})
render()

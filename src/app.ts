import { last, deflate, range, moving, ratio, stats, type Series } from './finance.ts'
import { seriesColor, lines, num, percent, tone, clearCharts, paint } from './chart.ts'
import {
  assets,
  keys,
  prices,
  names,
  equities,
  convert,
  events,
  updated,
  cpi,
  currency,
  type Key,
} from './data.ts'
import {
  button,
  icon,
  watchlist,
  metrics,
  selector,
  note,
  returnsView,
  table,
  tabs,
  moneyDigits,
} from './ui.ts'
import {
  state as s,
  comparison,
  composition,
  memberRows,
  drawdowns,
  rollingView,
  valuation,
} from './research.ts'
import { backtest, plan, savePlan, resetPlan } from './invest.ts'
import { isMetal, indexQuotes, quoteLink, syncQuotes } from './quotes.ts'
import { historicalStatus, researchStatus } from './status.ts'

const $ = <T extends HTMLElement = HTMLElement>(query: string) => document.querySelector<T>(query)!
const modal = $<HTMLDialogElement>('dialog')
const appearance = document.documentElement.dataset
const modes = { theme: ['light', 'dark'], marketColors: ['red-up', 'green-up'] }
type Pref = keyof typeof modes
for (const key of Object.keys(modes) as Pref[]) {
  appearance[key] = modes[key][0]
  try {
    if (localStorage.getItem(key) === modes[key][1]) appearance[key] = modes[key][1]
  } catch {}
}
const pages = ['市场概览', '资产透视', '收益研究', '资产对比', '投资回测']
const navIcons = ['LayoutDashboard', 'BookOpen', 'ChartSpline', 'Scale', 'Wallet'] as const
const periods: [[number, string], ...[number, string][]] = [
  [1, '1月'],
  [3, '3月'],
  [-1, '今年'],
  [12, '1年'],
  [36, '3年'],
  [60, '5年'],
  [120, '10年'],
  [0, '全部'],
]
let k: Key = 'NDX',
  page = 0,
  period = 120,
  dates: string[] | undefined,
  expanded = false,
  log = false,
  showEvents = false,
  offset = 0,
  tab = 'calendar',
  rank = false,
  dividend = false,
  realReturns = false
const ma = new Set<number>()
resetPlan(k)
let selected: Series = [],
  full: Series = []
function header() {
  const dark = appearance.theme === 'dark'
  const red = appearance.marketColors === 'red-up'
  $('header').innerHTML =
    `<div class="bar"><button class="brand" data-go="0">${$('#brand-mark').innerHTML}<strong>远观</strong></button><span class="slogan">先认知 <wbr>后投资</span>
 <nav>${pages.map((name, i) => `<button data-go="${i}" ${page === i ? 'aria-current="page"' : ''}>${icon(navIcons[i])}${name}</button>`).join('')}</nav>
 <div class="tools"><button class="status" data-do="sources" aria-label="数据状态">${icon('Database', 16)}<span>数据状态</span></button><em></em>${button('marketColors', red ? '红涨绿跌，切换为绿涨红跌' : '绿涨红跌，切换为红涨绿跌', 'marketColors')}${button('theme', dark ? '浅色主题' : '深色主题', dark ? 'Sun' : 'Moon')}</div></div>`
}
const ranges = () =>
  `<div class="ranges">${periods.map(([v, l]) => `<button data-period="${v}" class="${!dates && period === v ? 'active' : ''}">${l}</button>`).join('')}<button data-do="dates" aria-label="自定义日期" title="自定义日期" class="${dates ? 'active' : ''}">${icon('CalendarDays', 16)}</button></div>`
const metalBasis = () => tabs('basis', { local: '美元', CNY: '人民币' }, s.basis)
const yuan = () => s.basis === 'CNY'
const unit = (key: Key) =>
  isMetal(key) ? (yuan() ? '人民币 / 金衡盎司' : '美元 / 金衡盎司') : key === 'CNY' ? '人民币 / 美元' : '点'
const basis = () => tabs('basis', { local: '原币', CNY: '人民币' }, s.basis)
const reinvest = () => tabs('dividend', { price: '价格', total: '全收益' }, dividend ? 'total' : 'price')
const dateStr = (xs: Series) => (xs.length ? xs[0][0] + ' — ' + last(xs)[0] : '无共同报价')
function home() {
  const [day, value] = last(full),
    prev = full.at(-2)![1],
    change = ratio(prev, value),
    cls = tone(change),
    digit = moneyDigits(k)
  const indicators = [50, 200]
    .filter((n) => ma.has(n))
    .map((n) => ({
      label: 'MA' + n,
      xs: moving(full, n).filter((r) => r[0] >= selected[0][0] && r[0] <= last(selected)[0]),
      color: seriesColor(n === 50 ? 1 : 2),
    }))
  const m = stats(selected)
  const toolbar = `<div class="chartbar">${ranges()}<div class="quick">${[50, 200].map((n) => `<button data-ma="${n}" class="${ma.has(n) ? 'marked' : ''}"><i></i>MA${n}</button>`).join('')}<button data-do="log" class="${log ? 'marked' : ''}">对数</button>${button('events', showEvents ? '隐藏市场事件' : '标注市场事件', 'History')}</div></div>`
  const dailyNote =
    k === 'GOLD' ? '午后基准' : k === 'CNY' ? 'H.10 日值' : k === 'SILVER' ? '现货日线' : '日线收盘'
  return `<div class="dashboard"><section class="panel focus ${expanded ? 'expanded' : ''}"><div class="quotehead"><div>${selector(k)}
 <div class="quote"><strong>${num(value, digit)}</strong><span class="${cls}">${value > prev ? '+' : ''}${num(value - prev, digit)}</span><b class="${cls}">${icon(change >= 0 ? 'ArrowUpRight' : 'ArrowDownRight', 16)}${percent(change)}</b></div>
 <div class="asof"><time datetime="${day}">${day}</time> · ${dailyNote} · ${unit(k)}</div></div>
 <div class="actions">${button('csv', '导出 CSV', 'Download')}${button('expand', expanded ? '退出全屏' : '放大图表', expanded ? 'Minimize2' : 'Maximize2')}</div></div>
 <div class="quote-meta"><a href="${quoteLink(k, yuan())}" target="_blank" rel="noopener">查看最新参考价 ${icon('ArrowUpRight', 14)}</a>${isMetal(k) ? metalBasis() : ''}</div>
 ${toolbar}<div id="chart" data-len="${selected.length}">${lines([{ label: names[k] + ' · ' + unit(k), xs: selected, color: seriesColor(keys.indexOf(k)) }, ...indicators], { log, main: true, events: showEvents ? events : undefined, digits: digit })}</div>
 <div class="graphnote"><span>${dateStr(selected)}</span><span>${isMetal(k) && yuan() ? '历史折算 · 美元价格 × 美联储 H.10' : unit(k)}</span></div>
 ${metrics([
   ['区间收益', percent(m.total), tone(m.total)],
   ['复合年化', percent(m.cagr), tone(m.cagr)],
   ['最大回撤', percent(m.dd), 'down'],
   ['年化波动率', num(m.vol * 100) + '%'],
   ['区间最高', num(m.high, digit)],
   ['区间最低', num(m.low, digit)],
 ])}</section>
 ${watchlist(k, rank)}</div>${returnsView(k, false, offset, full)}`
}
function research() {
  const top = tabs(
    'tab',
    { calendar: '收益日历', draw: '回撤周期', rolling: '滚动收益', value: '估值与盈利' },
    tab,
    'subnav',
  )
  if (tab === 'value') return top + valuation(k)
  const nominal = convert(k, s.basis, dividend)
  const index = cpi[s.basis === 'CNY' ? 'CNY' : currency(k)]
  const xs = realReturns ? deflate(nominal, index) : nominal
  const subset = range(xs, period, dates)
  const controls =
    '<div class="filters">' +
    (tab === 'calendar' ? '<span>按自然年与自然月统计</span>' : ranges()) +
    '<div class="controls">' +
    tabs('inflation', { nominal: '名义', actual: '扣通胀' }, realReturns ? 'actual' : 'nominal') +
    (equities.includes(k) ? reinvest() : '') +
    (isMetal(k) ? metalBasis() : k !== 'CNY' && assets[k][2] !== '中国' ? basis() : '') +
    (isMetal(k) && yuan() ? note('人民币历史金额按美元价格 × 美联储 H.10 汇率折算。序列截至 ' + last(nominal)[0] + '。') : '') +
    '</div></div>' +
    (realReturns
      ? note(
          '按计价币种当月 CPI 事后折算，始于 ' +
            xs[0][0] +
            '，截至 ' +
            last(xs)[0] +
            '。实际收益衡量购买力变化。',
        )
      : '')
  if (tab === 'calendar')
    return (
      top +
      controls +
      returnsView(k, true, 0, xs) +
      note(
        '以相邻年末或月末最后一个有效报价计算。首个不完整年份不单列全年收益，当前年截至最近观测。点击年度卡片查看价格行情。',
      )
    )
  return (
    top +
    controls +
    (subset.length < 3
      ? note('样本不足，请调整日期。')
      : '<small>' +
        dateStr(subset) +
        '</small>' +
        (tab === 'draw' ? drawdowns(subset) : rollingView(xs, subset)))
  )
}
function render() {
  const focused = document.activeElement
  const attributes = focused?.tagName === 'BUTTON'
    ? [...focused.attributes].filter(({ name }) => name.startsWith('data-'))
    : focused && ['INPUT', 'SELECT'].includes(focused.tagName) && focused.hasAttribute('name')
      ? [focused.getAttributeNode('name')!]
      : []
  const focusSelector = attributes.length && focused?.closest('header, main, footer')
    ? focused.tagName + attributes.map(({ name, value }) => '[' + name + '="' + CSS.escape(value) + '"]').join('')
    : ''
  clearCharts()
  header()
  full = isMetal(k) && yuan() ? convert(k, 'CNY', false) : prices[k]
  const strip = $('.market-strip')
  strip.hidden = page !== 0 || expanded
  if (page === 0) syncQuotes(yuan())
  selected = range(full, period, dates)
  if (page === 0 && selected.length < 2) {
    dates = undefined
    selected = range(full, period)
  }
  const title = page
    ? '<div class="title"><h1>' +
      pages[page] +
      '</h1>' +
      (page < 3
        ? selector(k)
        : page === 3
          ? tabs('pair', { compare: '多资产', metals: '金银比' }, s.pair)
          : reinvest()) +
      '</div>'
    : ''
  $('main').innerHTML =
    title +
    (page === 0
      ? home()
      : page === 1
        ? composition(k)
        : page === 2
          ? research()
          : page === 3
            ? '<div class="filters">' +
              ranges() +
              (s.pair === 'compare' ? '<div class="controls">' + basis() + reinvest() + '</div>' : '') +
              '</div>' +
              comparison(period, dates, dividend)
            : '<div class="filters">' +
              ranges() +
              '<small>' +
              (dates ? dates.join(' — ') : '以共同报价日计算') +
              '</small></div>' +
              backtest(period, dates, dividend))
  $('footer').innerHTML =
    '<span>远观 &nbsp; · &nbsp; 先认知 <wbr>后投资</span><button data-do="sources">数据来源与计算口径 ' +
    icon('ChevronRight', 13) +
    '</button><span>仅供研究，历史表现不代表未来收益</span>'
  document.body.classList.toggle('full', expanded)
  paint()
  if (focusSelector) $(focusSelector)?.focus({ preventScroll: true })
  const selectedRow = $<HTMLElement>('.watchrow.chosen')
  if (selectedRow && innerWidth <= 920)
    selectedRow.parentElement!.scrollLeft =
      selectedRow.offsetLeft - selectedRow.parentElement!.offsetLeft - 10
}
function dialog(title: string, html: string) {
  if (modal.open) return
  modal.innerHTML =
    '<div class="heading"><h2 id="dialog-title">' + title + '</h2>' + button('close', '关闭', 'X') + '</div>' + html
  modal.showModal()
}
function sources() {
  const h10 = $('#data').dataset.h10
  dialog(
    '数据状态',
    `<p class="status-intro">TradingView 行情栏随网页打开或刷新在浏览器内更新。纳斯达克100和标普500通过指数供应商的行情页查看。逐项打开可查看行情时间与市场状态，报价可能实时、延迟或停留在收盘。</p>
      <h3>市场行情</h3><p class="status-intro">日线快照 <time datetime="${updated}">${new Date(updated).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</time>（北京时间）</p>` +
      table(['资产', '最新参考行情', '历史来源', '最新历史观测', '历史周期'], historicalStatus(yuan()), 'data-status') +
      `<details open><summary>成分、全收益与宏观数据</summary>` +
      table(['数据', '来源', '观测日期', '发布或采集周期'], researchStatus(), 'data-status') +
      `</details><details><summary>历史口径与换算</summary><div class="explain">
      <p>${h10 ? '美联储 H.10 已交叉核验至 ' + h10 + '。' : ''}「观测较早」按数据发布周期判断，节假日和发布延迟会影响时间。</p>
      <p>日线与盘中报价独立。黄金历史使用伦敦午后基准，白银使用现货日线。人民币历史金额用美元价乘以当日或此前最近 8 天内的 H.10 汇率，且不超过最后一个汇率观测日。人民币盘中金银使用 TradingView 的 XAUCNY、XAGCNY 报价，两个渠道的时点和定价口径各自独立。</p>
      <p>NDX 在 1986 年前及 2002-01-29、SPX 较早历史由 Yahoo Finance 补录。重叠以 FRED 为准，标普正式发布前为前身数据。中证A500 的两条缺值由东方财富补充。发布前的回溯历史属于模拟数据。</p>
      <p>默认价格指数剔除分红。全收益使用 NASDAQXNDX、Yahoo Finance ^SP500TR 和中证对应全收益指数，假设分红再投入。美国 CPI 采用未季调 CPI，中国 CPI 从 OECD 衔接至 BIS 月度变化，按月事后折算。复合年化按 365.2425 天计算，样本满一年才年化。年化波动率采用日收益样本标准差与 252 日交易假设。</p>
      </div></details>`,
  )
}
function go(index: number) {
  page = index
  expanded = false
  if (index === 1) {
    s.industry = ''
    s.query = ''
  }
  window.scrollTo(0, 0)
}
function toggle(field: Pref) {
  const [a, b] = modes[field]
  appearance[field] = appearance[field] === a ? b : a
  try {
    localStorage.setItem(field, appearance[field]!)
  } catch {}
}
function csv() {
  const maps = [...ma].map((n) => new Map(moving(full, n)))
  const content = [
    '日期,' + names[k] + ' (' + unit(k) + ')' + [...ma].map((n) => ',MA' + n).join(''),
    ...selected.map(([d, p]) => [d, p, ...maps.map((m) => m.get(d)?.toFixed(4) ?? '')].join(',')),
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv' }))
  a.download = '远观-' + k + (isMetal(k) ? (yuan() ? '-CNY' : '-USD') : '') + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function changeAsset(key: Key) {
  k = key
  offset = 0
  dates = undefined
  s.industry = ''
  s.query = ''
  resetPlan(k)
}
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest('button')
  if (!el || (el.type === 'submit' && el.closest('form') && !el.dataset.do)) return
  const d = el.dataset,
    a = d.do
  if (a === 'sources') return sources()
  if (a === 'close') return modal.close()
  if (a === 'csv') return csv()
  if (a === 'dates')
    return dialog(
      '选择研究区间',
      `<form id="dates"><label>开始日期<input name="a" type="date" required value="${dates?.[0] || selected[0]?.[0] || full[0][0]}"></label><label>结束日期<input name="b" type="date" required value="${dates?.[1] || last(full)[0]}"></label><small id="validation"></small><button class="primary">应用日期</button></form>`,
    )
  if (a === 'theme' || a === 'marketColors') toggle(a)
  if (a === 'expand') expanded = !expanded
  if (a === 'log') log = !log
  if (a === 'rank') rank = !rank
  if (a === 'events') showEvents = !showEvents
  if (a === 'savePlan' || a === 'clearPlan') savePlan(a === 'clearPlan')
  if (a === 'older')
    offset = Math.min(
      offset + 6,
      Math.floor((+last(full)[0].slice(0, 4) - +full[0][0].slice(0, 4) - 1) / 6) * 6,
    )
  if (a === 'newer') offset = Math.max(0, offset - 6)
  if (d.ma) {
    const n = +d.ma
    ma.has(n) ? ma.delete(n) : ma.add(n)
  }
  if (d.go != null) go(+d.go)
  if (d.asset) changeAsset(d.asset as Key)
  if (d.period != null) {
    period = +d.period
    dates = undefined
  }
  if (d.year) {
    const from = full.filter(([day]) => day < d.year! + '-01-01').at(-1)
    dates = [from?.[0] || d.year + '-01-01', d.year + '-12-31']
    go(0)
  }
  if (d.tab) tab = d.tab
  if (d.years) s.years = +d.years
  if (d.basis) s.basis = d.basis
  if (d.metric) s.metric = d.metric
  if (d.pair) s.pair = d.pair
  if (d.view) s.view = d.view
  if (d.inflation) realReturns = d.inflation === 'actual'
  if (d.dividend) dividend = d.dividend === 'total'
  if (d.real) plan.real = d.real === 'real'
  if (d.compare) {
    const key = d.compare as Key
    if (!s.compare.includes(key)) s.compare.push(key)
    else if (s.compare.length > 1) s.compare.splice(s.compare.indexOf(key), 1)
  }
  if (d.hold) {
    const key = d.hold as Key
    if (plan.weights[key] != null) {
      if (Object.keys(plan.weights).length > 1) delete plan.weights[key]
    } else plan.weights[key] = 0
    const picked = Object.keys(plan.weights) as Key[],
      w = Math.floor(10000 / picked.length) / 100
    picked.forEach((x, i) => (plan.weights[x] = i ? w : +(100 - (picked.length - 1) * w).toFixed(2)))
  }
  render()
  if (d.target) $('#' + d.target).scrollIntoView({ block: 'start' })
  if (a === 'savePlan') $('.reports')?.scrollIntoView({ block: 'center' })
})
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement,
    n = el.name
  if (n === 'query') {
    s.query = el.value
    $('#constituents').innerHTML = memberRows(k)
    return
  }
  if (!el.closest('#invest')) return
  if (n.startsWith('w_')) plan.weights[n.slice(2) as Key] = +el.value
  if (n === 'amount' || n === 'day' || n === 'fee') plan[n] = +el.value
})
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement,
    n = el.name
  if (el.tagName !== 'SELECT') return
  if (n === 'asset') changeAsset(el.value as Key)
  if (n === 'other') s.other = el.value as Key
  if (n === 'sort' || n === 'industry') {
    s[n] = el.value
    $('#constituents').innerHTML = memberRows(k)
    return
  }
  if (n === 'currency' || n === 'frequency' || n === 'rebalance') Object.assign(plan, { [n]: el.value })
  render()
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const form = e.target as HTMLFormElement
  if (form.id === 'dates') {
    const fd = new FormData(form),
      a = String(fd.get('a')),
      b = String(fd.get('b'))
    if (a >= b || (page === 0 && range(full, 0, [a, b]).length < 2)) {
      $('#validation').textContent = '请选择至少包含两个报价日的区间'
      return
    }
    dates = [a, b]
    modal.close()
  }
  render()
})
modal.addEventListener('click', (e) => {
  if (e.target !== modal) return
  const { left, right, top, bottom } = modal.getBoundingClientRect()
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) modal.close()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && expanded && !modal.open) {
    expanded = false
    render()
  }
})
$('.market-index-links').innerHTML = Object.entries(indexQuotes).map(([key, url]) =>
  `<a href="${url}" target="_blank" rel="noopener">${names[key as Key]} ${icon('ArrowUpRight', 12)}</a>`,
).join('')
function networkStatus() {
  $('.market-strip').classList.toggle('offline', !navigator.onLine)
  if (navigator.onLine) syncQuotes(yuan())
}
window.addEventListener('online', networkStatus)
window.addEventListener('offline', networkStatus)
networkStatus()
render()

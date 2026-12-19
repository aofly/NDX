import { days, declines, last, deflate, range, moving, ratio, stats, type Series } from './finance.ts'
import {
  seriesColor,
  lines,
  num,
  percent,
  tone,
  clearCharts,
  paint,
  download,
  exportChart,
  zoomTo,
} from './chart.ts'
import {
  assets,
  keys,
  prices,
  names,
  equities,
  convert,
  events,
  fxBasis,
  cpi,
  currency,
  type Key,
} from './data.ts'
import {
  coverage,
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
import {
  calculator,
  forecast,
  restorePlan,
  exportPlan,
  backtest,
  plan,
  savePlan,
  resetPlan,
} from './invest.ts'
import { isMetal, chartHistory, quote, refresh, historyKind } from './quotes.ts'
import { dictionary } from './terms.ts'
import { statusCenter, marketStatus } from './status.ts'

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
  [240, '20年'],
  [360, '30年'],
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
  rank = 0,
  dividend = false,
  realReturns = false
let high = false,
  shade = false,
  customMA = 0
const ma = new Set<number>()
try {
  const prefs = JSON.parse(localStorage.getItem('chartPrefs') || '{}')
  high = prefs.high === true
  shade = prefs.shade === true
  log = prefs.log === true
  showEvents = prefs.showEvents === true
  if (Number.isInteger(prefs.customMA) && prefs.customMA >= 2 && prefs.customMA <= 1000)
    customMA = prefs.customMA
  for (const n of [50, 200, customMA]) if (n && prefs.ma?.includes(n)) ma.add(n)
} catch {}
function remember() {
  try {
    localStorage.setItem(
      'chartPrefs',
      JSON.stringify({ high, shade, log, showEvents, customMA, ma: [...ma] }),
    )
  } catch {}
}
resetPlan(k)
let calendarData: Series = []
let selected: Series = [],
  full: Series = []
function header() {
  const dark = appearance.theme === 'dark'
  const red = appearance.marketColors === 'red-up'
  $('header').innerHTML =
    `<div class="bar"><button class="brand" data-go="0">${$('#brand-mark').innerHTML}<strong>远观</strong></button><span class="slogan">先认知 <wbr>后投资</span>
 <nav>${pages.map((name, i) => `<button data-go="${i}" ${page === i ? 'aria-current="page"' : ''}>${icon(navIcons[i])}${name}</button>`).join('')}</nav>
 <div class="tools">${button('learn', '金融术语', 'CircleHelp')}<button class="status" data-do="sources" aria-label="数据状态">${icon('Database', 16)}<span>数据状态</span></button><em></em>${button('marketColors', red ? '红涨绿跌，切换为绿涨红跌' : '绿涨红跌，切换为红涨绿跌', 'marketColors')}${button('theme', dark ? '浅色主题' : '深色主题', dark ? 'Sun' : 'Moon')}</div></div>`
}
const ranges = () =>
  `<div class="ranges">${periods.map(([v, l]) => `<button data-period="${v}" class="${!dates && period === v ? 'active' : ''}">${l}</button>`).join('')}<button data-do="dates" aria-label="区间测量" title="区间测量" class="${dates ? 'active' : ''}">${icon('CalendarDays', 16)}</button></div>`
const metalBasis = () => tabs('basis', { local: '美元/盎司', CNY: '人民币/克' }, s.basis)
const yuan = () => s.basis === 'CNY'
const unit = (key: Key) =>
  isMetal(key) ? (yuan() ? '人民币 / 克' : '美元 / 金衡盎司') : key === 'CNY' ? '人民币 / 美元' : '点'
const basis = () => tabs('basis', { local: '原币', CNY: '人民币' }, s.basis)
const reinvest = () => tabs('dividend', { price: '价格', total: '全收益' }, dividend ? 'total' : 'price')
const dateStr = (xs: Series) => (xs.length ? xs[0][0] + ' — ' + last(xs)[0] : '无共同报价')
function currentQuote() {
  const { day, value, prev, kind, observed, state, source, fx, change, baseline } = quote(k, yuan())
  const digit = moneyDigits(k),
    cls = tone(change)
  return `<div class="quote"><strong>${num(value, digit)}</strong><span class="${cls}">${value > prev ? '+' : ''}${num(value - prev, digit)}</span><b class="${cls}">${change ? icon(change > 0 ? 'ArrowUpRight' : 'ArrowDownRight', 16) : ''}${percent(change)}</b></div>
 <div class="asof"><b>${kind}</b> · ${unit(k)} · <time datetime="${day}">${observed}</time> ${state ? '<span class="lag">' + state + '</span>' : ''}</div><small>${source} · ${baseline} ${num(prev, digit)}${fx ? '<span>汇率 ' + fx.day.slice(5) + ' · ' + num(fx.value, 4) + '</span>' : ''}</small>`
}
function home() {
  const digit = moneyDigits(k)
  const movingPeriods = Array.from(new Set([50, 200, customMA].filter(Boolean)))
  const indicators = movingPeriods
    .filter((n) => ma.has(n))
    .map((n) => ({
      label: 'MA' + n,
      xs: moving(full, n).filter((r) => r[0] >= selected[0][0] && r[0] <= last(selected)[0]),
      color: seriesColor(n === 50 ? 9 : n === 200 ? 10 : 11),
    }))
  const m = stats(selected)
  const toolbar = `<div class="chartbar">${ranges()}<div class="quick">${movingPeriods.map((n) => `<button data-ma="${n}" class="${ma.has(n) ? 'marked' : ''}"><i></i>MA${n}</button>`).join('')}<button data-do="log" class="${log ? 'marked' : ''}">对数</button>${button('settings', '自定义均线与标记', 'SlidersHorizontal')}${button('events', showEvents ? '隐藏市场事件' : '标注市场事件', 'History')}</div></div>`
  const episode = shade ? declines(selected).episodes[0] : null
  const [day, price] = last(selected)
  return `<div class="dashboard"><section class="panel focus ${expanded ? 'expanded' : ''}"><div class="quotehead"><div>${selector(k)}
 <div id="current" aria-live="polite">${currentQuote()}</div></div>
 <div class="actions">${button('csv', '导出 CSV', 'Download')}${button('expand', expanded ? '退出全屏' : '放大图表', expanded ? 'Minimize2' : 'Maximize2')}</div></div>
 <div class="quote-meta"><span>${historyKind(k, day)} · ${day}　${num(price, digit)} ${unit(k)}</span>${isMetal(k) ? metalBasis() : ''}</div>
 ${toolbar}<div id="chart" data-len="${selected.length}">${lines([{ label: names[k] + ' · ' + unit(k), xs: selected, color: seriesColor(keys.indexOf(k)) }, ...indicators], { log, high, shade: episode ? [episode.start, episode.bottom] : undefined, main: true, events: showEvents ? events : undefined, digits: digit })}</div>
 <div class="graphnote"><span>${coverage(selected, period, dates)} · ${days(selected[0][0], day)} 天</span><span>${isMetal(k) && yuan() ? '美元价 × 汇率 ÷ 31.1034768' : episode ? '阴影为最大回撤下跌段' : unit(k)}</span></div>
 ${metrics([
   ['区间收益', percent(m.total), tone(m.total)],
   ['复合年化', percent(m.cagr), tone(m.cagr)],
   ['最大回撤', percent(m.dd), 'down'],
   ['年化波动率', num(m.vol * 100) + '%'],
   ['区间最高', num(m.high, digit)],
   ['区间最低', num(m.low, digit)],
 ])}</section>
 ${watchlist(k, rank, yuan())}</div>${returnsView(k, false, offset, full)}`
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
  calendarData = xs
  const controls =
    '<div class="filters">' +
    (tab === 'calendar' ? '<span>按自然年与自然月统计</span>' : ranges()) +
    '<div class="controls">' +
    tabs('inflation', { nominal: '名义', actual: '扣通胀' }, realReturns ? 'actual' : 'nominal') +
    (equities.includes(k) ? reinvest() : '') +
    (isMetal(k) ? metalBasis() : k !== 'CNY' && assets[k][2] !== '中国' ? basis() : '') +
    (isMetal(k) && yuan()
      ? note(
          '人民币每克按美元价格 × 汇率 ÷ 31.1034768 折算。' +
            fxBasis +
            '。序列截至 ' +
            last(nominal)[0] +
            '。',
        )
      : '') +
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
        coverage(subset, period, dates) +
        '</small>' +
        (tab === 'draw' ? drawdowns(subset) : rollingView(xs, subset)))
  )
}
function render() {
  const focused = document.activeElement
  const attributes =
    focused?.tagName === 'BUTTON'
      ? [...focused.attributes].filter(({ name }) => name.startsWith('data-'))
      : focused && ['INPUT', 'SELECT'].includes(focused.tagName) && focused.hasAttribute('name')
        ? [focused.getAttributeNode('name')!]
        : []
  const focusSelector =
    attributes.length && focused?.closest('header, main, footer')
      ? focused.tagName +
        attributes.map(({ name, value }) => '[' + name + '="' + CSS.escape(value) + '"]').join('')
      : ''
  clearCharts()
  header()
  full = chartHistory(k, yuan())
  calendarData = full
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
              (s.pair === 'compare'
                ? '<div class="controls">' +
                  tabs(
                    'inflation',
                    { nominal: '名义', actual: '扣通胀' },
                    realReturns ? 'actual' : 'nominal',
                  ) +
                  basis() +
                  reinvest() +
                  '</div>'
                : '') +
              '</div>' +
              comparison(period, dates, dividend, realReturns)
            : '<div class="filters">' +
              ranges() +
              '<small>' +
              (dates ? dates.join(' — ') : '以共同报价日计算') +
              '</small></div>' +
              backtest(period, dates, dividend) +
              calculator())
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
    '<div class="heading"><h2 id="dialog-title">' +
    title +
    '</h2>' +
    button('close', '关闭', 'X') +
    '</div>' +
    html
  modal.showModal()
  modal.scrollTop = 0
}
function updateQuotes() {
  if (page === 0) {
    $('#current').innerHTML = currentQuote()
    const scroll = $('.watchbody').scrollLeft
    const f = document.activeElement?.closest<HTMLElement>('.watchrow')?.dataset.asset
    $('.watch').outerHTML = watchlist(k, rank, yuan())
    $('.watchbody').scrollLeft = scroll
    if (f) $('[data-asset="' + f + '"]').focus({ preventScroll: true })
  }
  if (modal.open && $('#live-status')) $('#live-status').innerHTML = marketStatus(yuan())
}
function sources() {
  dialog('数据状态', statusCenter(yuan()))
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
  download(k + (isMetal(k) ? (yuan() ? '-CNY-g' : '-USD-oz') : ''), content)
}
function changeAsset(key: Key) {
  k = key
  s.valuation = 'main'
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
  if (a === 'refresh') return void refresh(updateQuotes)
  if (a === 'learn' || d.term) return dialog('金融术语', dictionary(d.term))
  if (d.export) return exportChart(+d.export)
  if (d.zoom) {
    const [from, to] = d.zoom.split(',')
    return zoomTo(from, to)
  }
  if (d.calendar) {
    const end = calendarData.findLastIndex(([day]) => day.startsWith(d.calendar!))
    const start = calendarData.findIndex(([day]) => day.startsWith(d.calendar!)) - 1
    if (start < 0 || end <= start) return
    const sample = calendarData.slice(start, end + 1),
      m = stats(sample)
    return dialog(
      d.calendar + ' · ' + names[k],
      metrics([
        ['区间收益', percent(m.total), tone(m.total)],
        ['最大回撤', percent(m.dd), 'down'],
        ['持有时间', days(sample[0][0], last(sample)[0]) + ' 天'],
      ]) +
        note(
          dateStr(sample) +
            ' · ' +
            (page === 2 && realReturns ? '扣通胀' : '名义') +
            ' · ' +
            (page === 2 && dividend && equities.includes(k) ? '全收益' : '价格收益'),
        ),
    )
  }
  if (a === 'settings')
    return dialog(
      '图表显示',
      `<form id="settings"><label>自定义均线（2–1000 个报价日，留空移除）<input type="number" name="ma" min="2" max="1000" value="${customMA || ''}"></label><label><input type="checkbox" name="high" ${high ? 'checked' : ''}>标记区间最高点</label><label><input type="checkbox" name="shade" ${shade ? 'checked' : ''}>标出最大回撤下跌区间</label><small>拖动平移，Ctrl + 滚轮或双指缩放。选择日历可测量任意区间，缩放仅调整视野。</small><button class="primary">保存显示偏好</button></form>`,
    )
  if (a === 'exportPlan') return exportPlan()
  if (d.restore != null) {
    const r = restorePlan(Number(d.restore))
    dates = r.dates
    dividend = r.dividend
    window.scrollTo(0, 0)
  }
  if (d.remove != null) savePlan(false, Number(d.remove))
  if (a === 'sources') return sources()
  if (a === 'close') return modal.close()
  if (a === 'csv') return csv()
  if (a === 'dates') {
    const periodDates = $('[data-interval]')?.dataset.interval?.split(',')
    const display = page === 2 ? range(calendarData, period, dates) : selected
    return dialog(
      '区间测量',
      `<form id="dates"><label>开始日期<input name="a" type="date" required value="${dates?.[0] || periodDates?.[0] || display[0]?.[0] || full[0][0]}"></label><label>结束日期<input name="b" type="date" required value="${dates?.[1] || periodDates?.[1] || last(display)?.[0] || last(full)[0]}"></label><small id="validation"></small><button class="primary">应用日期</button></form>`,
    )
  }
  if (a === 'theme' || a === 'marketColors') toggle(a)
  if (a === 'expand') expanded = !expanded
  if (a === 'log') log = !log
  if (a === 'rank') {
    rank = (rank + 1) % 3
    updateQuotes()
    return
  }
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
  if (d.ma || a === 'log' || a === 'events') remember()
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
  if (d.basis) {
    s.basis = d.basis
    offset = 0
  }
  if (d.metric) s.metric = d.metric
  if (d.pair) s.pair = d.pair
  if (d.valuation) s.valuation = d.valuation
  if (d.sector) s.sector = d.sector
  if (d.curve) s.curve = d.curve
  if (d.order) s.order = d.order as typeof s.order
  if (d.highlight) s.highlight = s.highlight === names[d.highlight as Key] ? '' : names[d.highlight as Key]
  if (d.view) s.view = d.view
  if (d.inflation) realReturns = d.inflation === 'actual'
  if (d.dividend) dividend = d.dividend === 'total'
  if (d.real) plan.real = d.real === 'real'
  if (d.compare) {
    s.highlight = ''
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
  if (d.highlight) $('.choices').closest('section')?.scrollIntoView({ block: 'start' })
  if (d.target) $('#' + d.target).scrollIntoView({ block: 'start' })
  if (a === 'savePlan') $('.reports')?.scrollIntoView({ block: 'center' })
})
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement,
    n = el.name
  if (el.closest('.goal')) {
    $('#forecast').innerHTML = forecast()
    return
  }
  if (n === 'glossary') {
    const items = [...modal.querySelectorAll<HTMLElement>('.definition')]
    items.forEach(
      (row) => (row.hidden = !row.textContent!.toLowerCase().includes(el.value.toLowerCase().trim())),
    )
    $('#no-term').hidden = items.some((x) => !x.hidden)
    return
  }
  if (n === 'query') {
    s.query = el.value
    $('#constituents').innerHTML = memberRows(k)
    return
  }
  if (!el.closest('#invest')) return
  if (el.tagName === 'INPUT') {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-do=savePlan],[data-do=exportPlan]'))
      btn.disabled = true
    $('#invest .primary').textContent = '重新计算'
  }
  if (n.startsWith('w_')) plan.weights[n.slice(2) as Key] = +el.value
  if (n === 'amount' || n === 'day' || n === 'fee') plan[n] = +el.value
})
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement,
    n = el.name
  if (el.tagName !== 'SELECT') return
  if (n === 'jump') return $('#month-' + el.value).scrollIntoView({ block: 'center' })
  if (n === 'crisis') s.crisis = el.value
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
  if (form.id === 'settings') {
    const data = new FormData(form)
    if (customMA) ma.delete(customMA)
    customMA = Number(data.get('ma'))
    if (customMA) ma.add(customMA)
    high = data.has('high')
    shade = data.has('shade')
    remember()
    modal.close()
  }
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
window.addEventListener('online', () => refresh(updateQuotes))
render()
void refresh(updateQuotes)

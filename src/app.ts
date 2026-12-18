import { last, days, deflate, range, moving, ratio, stats, type Series } from './finance.ts'
import { lines, num, percent, tone, clearCharts, paint } from './chart.ts'
import {
  assets,
  keys,
  prices,
  latest,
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
    `<div class="bar"><button class="brand" data-go="0"><img src="${$<HTMLLinkElement>('link[rel=icon]').href}" alt=""><strong>远观</strong></button><span class="slogan">先认知，后投资。</span>
 <nav>${pages.map((name, i) => `<button data-go="${i}" ${page === i ? 'aria-current="page"' : ''}>${icon(navIcons[i])}${name}</button>`).join('')}</nav>
 <div class="tools"><button class="status" data-do="sources" aria-label="数据说明">${icon('Database', 16)}<span>数据说明</span></button><em></em>${button('marketColors', red ? '红涨绿跌，切换为绿涨红跌' : '绿涨红跌，切换为红涨绿跌', 'marketColors')}${button('theme', dark ? '浅色主题' : '深色主题', dark ? 'Sun' : 'Moon')}</div></div>`
}
const ranges = () =>
  `<div class="ranges">${periods.map(([v, l]) => `<button data-period="${v}" class="${!dates && period === v ? 'active' : ''}">${l}</button>`).join('')}<button data-do="dates" aria-label="自定义日期" title="自定义日期" class="${dates ? 'active' : ''}">${icon('CalendarDays', 16)}</button></div>`
const basis = () => tabs('basis', { local: '原币', CNY: '人民币' }, s.basis)
const reinvest = () => tabs('dividend', { price: '价格', total: '全收益' }, dividend ? 'total' : 'price')
const dateStr = (xs: Series) => (xs.length ? xs[0][0] + ' — ' + last(xs)[0] : '无共同报价')
const when = (stamp: string) => stamp.slice(0, 16).replace('T', ' ')
function home() {
  const [stamp, value, prev] = latest[k],
    change = ratio(prev, value),
    cls = tone(change)
  const [day, close] = last(prices[k]),
    digit = moneyDigits(k)
  const age = days(stamp.slice(0, 10), new Date().toISOString().slice(0, 10))
  const indicators = [50, 200]
    .filter((n) => ma.has(n))
    .map((n) => ({
      label: 'MA' + n,
      xs: moving(full, n).filter((r) => r[0] >= selected[0][0] && r[0] <= last(selected)[0]),
      color: n === 50 ? '#eea433' : '#9565ee',
    }))
  const m = stats(selected)
  const toolbar = `<div class="chartbar">${ranges()}<div class="quick">${[50, 200].map((n) => `<button data-ma="${n}" class="${ma.has(n) ? 'marked' : ''}"><i></i>MA${n}</button>`).join('')}<button data-do="log" class="${log ? 'marked' : ''}">对数</button>${button('events', showEvents ? '隐藏市场事件' : '标注市场事件', 'History')}</div></div>`
  const dailyNote =
    k === 'GOLD' ? '午后基准' : k === 'CNY' ? 'H.10 日值' : k === 'SILVER' ? '现货日线' : '日线收盘'
  return `<div class="dashboard"><section class="panel focus ${expanded ? 'expanded' : ''}"><div class="quotehead"><div>${selector(k)}
 <div class="quote"><strong>${num(value, digit)}</strong><span class="${cls}">${value > prev ? '+' : ''}${num(value - prev, digit)}</span><b class="${cls}">${icon(change >= 0 ? 'ArrowUpRight' : 'ArrowDownRight', 16)}${percent(change)}</b></div>
 <div class="asof"><i class="${age > 4 ? 'stale' : ''}"></i>${age > 4 ? '待更新' : k === 'GOLD' || k === 'SILVER' ? '现货参考' : k === 'CNY' ? '在岸参考' : '延时报价'} · ${when(stamp)} 北京时间</div></div>
 <div class="actions">${button('csv', '导出 CSV', 'Download')}${button('expand', expanded ? '退出全屏' : '放大图表', expanded ? 'Minimize2' : 'Maximize2')}</div></div>
 ${toolbar}<div id="chart" data-len="${selected.length}">${lines([{ label: names[k], xs: selected }, ...indicators], { log, main: true, events: showEvents ? events : undefined, digits: digit })}</div>
 <div class="graphnote"><span>${dailyNote} · ${dateStr(selected)}</span><span>${day} &nbsp; ${num(close, digit)} ${k === 'CNY' ? '人民币' : equities.includes(k) ? '点' : '美元 / 盎司'}</span></div>
 ${metrics([
   ['区间收益', percent(m.total), tone(m.total)],
   ['复合年化', percent(m.cagr), tone(m.cagr)],
   ['最大回撤', percent(m.dd), 'down'],
   ['年化波动率', num(m.vol * 100) + '%'],
   ['区间最高', num(m.high, digit)],
   ['区间最低', num(m.low, digit)],
 ])}</section>
 ${watchlist(k, rank)}</div>${returnsView(k, false, offset)}`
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
    (k !== 'CNY' && assets[k][2] !== '中国' ? basis() : '') +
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
        '以相邻年末或月末最后一个有效报价计算。首个不完整年份不单列全年收益，当前年截至最近观测。点击年度卡片查看原币价格行情。',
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
  clearCharts()
  header()
  full = prices[k]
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
    '<span>远观 &nbsp; · &nbsp; 先认知，后投资。</span><button data-do="sources">数据来源与计算口径 ' +
    icon('ChevronRight', 13) +
    '</button><span>仅供研究，历史表现不代表未来收益</span>'
  document.body.classList.toggle('full', expanded)
  paint()
  const selectedRow = $<HTMLElement>('.watchrow.chosen')
  if (selectedRow && innerWidth <= 920)
    selectedRow.parentElement!.scrollLeft =
      selectedRow.offsetLeft - selectedRow.parentElement!.offsetLeft - 10
}
function dialog(title: string, html: string) {
  modal.innerHTML =
    '<div class="heading"><h2>' + title + '</h2>' + button('close', '关闭', 'X') + '</div>' + html
  modal.showModal()
}
function sources() {
  const anchor = (url: string, title: string) =>
    '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' + title + ' ↗</a>'
  const source = (key: Key) =>
    key === 'GOLD'
      ? anchor('https://www.gold.org/goldhub/data/gold-prices', '世界黄金协会 · 伦敦 PM')
      : key === 'SILVER'
        ? anchor('https://finance.sina.com.cn/futures/quotes/XAG.shtml', '新浪财经 · 伦敦银')
        : ['CNY', 'NDX', 'SPX'].includes(key)
          ? anchor(
              'https://fred.stlouisfed.org/series/' +
                (key === 'NDX' ? 'NASDAQ100' : key === 'SPX' ? 'SP500' : 'DEXCHUS'),
              'FRED · ' + (key === 'NDX' ? 'Nasdaq' : key === 'SPX' ? 'S&P DJI' : 'H.10'),
            )
          : anchor(
              'https://www.csindex.com.cn/#/indices/family/detail?indexCode=' + assets[key][1],
              '中证指数',
            )
  dialog(
    '数据来源与计算口径',
    table(
      ['资产', '日线来源', '首次观测', '最新行情', '日线条数', '参考报价 · 北京时间', '日线状态'],
      keys.map((key) => {
        const xs = prices[key],
          q = latest[key]
        const stale = days(last(xs)[0], new Date().toISOString().slice(0, 10)) > (key === 'CNY' ? 16 : 7)
        return [
          names[key],
          source(key),
          xs[0][0],
          last(xs)[0],
          num(xs.length, 0),
          when(q[0]),
          stale ? '待检查' : '正常',
        ]
      }),
    ) +
      `<div class="explain"><h3>两套行情，独立更新</h3><p>最近参考报价时间 ${when(
        Object.values(latest)
          .map((r) => r[0])
          .sort()
          .at(-1)!,
      )}（北京）。腾讯证券提供六个指数，新浪提供贵金属现货、在岸人民币。报价可能延迟，日涨跌对比供应商昨收。历史图表与统计只使用完整日线。状态按距今 7 天、汇率 16 天检查，并非实时交易状态。</p>
 <p>原四项日线快照 <time datetime="${updated}">${new Date(updated).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</time>（北京）。${$('#data').dataset.h10 ? '美元兑人民币已与美联储 H.10 核对至 ' + $('#data').dataset.h10 + '。' : ''}NDX 在 1986 年前及 2002-01-29、SPX 较早历史由 Yahoo Finance 补录。重叠以 FRED 为准，标普正式发布前为前身数据。USD/CNY 为美联储纽约午间汇率，按周发布。中证A500 的两条缺值由东方财富补充。发布前的回溯数据不可直接视作实盘表现。</p>
 <h3>成分与估值</h3><p>${anchor('https://stockanalysis.com/list/sp-500-stocks/', 'Stock Analysis')} 美股权重、价格及涨跌按采集日标记，Nasdaq 提供市值、行业及纳指名单核对。中证样本与月末权重分别更新，腾讯证券提供 A 股行情，行业参考中证行业子指数并按主营补充。中证估值表与月报、${anchor('https://datahub.io/core/s-and-p-500', 'Shiller 月度数据')}口径不同。缺失值显示为 —。</p>
 <h3>研究口径</h3><p>默认价格指数不含分红。全收益采用 NASDAQXNDX、Yahoo Finance ^SP500TR 和中证对应全收益指数，假设分红再投入。汇率用同日或此前最近 8 天内观测，不作未来填充。实际购买力采用 FRED 美国 CPIAUCNS 或中国 CHNCPIALLMINMEI（2025 年 4 月后按 BIS 中国 CPI 月度变化衔接），按月事后折算。复合年化按 365.2425 天，不满一年不年化；日收益样本标准差按 252 日年化。历史盈利比例按正收益样本计。</p>
 <p>各数据版权归权利人所有。研究用途不代表取得公开展示、抓取或分发许可。所有结果只用于历史分析。</p></div>`,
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
    '日期,' + names[k] + [...ma].map((n) => ',MA' + n).join(''),
    ...selected.map(([d, p]) => [d, p, ...maps.map((m) => m.get(d)?.toFixed(4) ?? '')].join(',')),
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv' }))
  a.download = '远观-' + k + '.csv'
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
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && expanded && !modal.open) {
    expanded = false
    render()
  }
})
render()

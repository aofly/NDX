import {
  RefreshCw,
  SlidersHorizontal,
  LayoutDashboard,
  BookOpen,
  ChartSpline,
  Scale,
  Wallet,
  Layers,
  ArrowUpDown,
  ChevronDown,
  Globe2,
  Clock,
  CircleHelp,
  History,
  Calculator,
  Sun,
  Moon,
  Database,
  Download,
  Maximize2,
  Minimize2,
  CalendarDays,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  ChevronLeft,
  X,
  ArrowRight,
  ChartNoAxesColumn,
  Grid2x2,
  type IconNode,
} from 'lucide'
import { type Series, last, calendar, ratio, declines, floorIndex, shift } from './finance.ts'
import { percent, num, spark, returnScale, tone, esc } from './chart.ts'
import { assets, names, prices, keys, type Key } from './data.ts'
import { term } from './terms.ts'
import { quote, loading, isMetal } from './quotes.ts'
const marketColors: IconNode = [
  ['path', { d: 'M6.5 20V4m-4 4 4-4 4 4', stroke: 'var(--up)', 'stroke-width': '2.4' }],
  ['path', { d: 'M17.5 4v16m-4-4 4 4 4-4', stroke: 'var(--down)', 'stroke-width': '2.4' }],
]
const icons = {
  marketColors,
  RefreshCw,
  SlidersHorizontal,
  LayoutDashboard,
  BookOpen,
  ChartSpline,
  Scale,
  Wallet,
  Layers,
  ArrowUpDown,
  ChevronDown,
  Globe2,
  Clock,
  CircleHelp,
  History,
  Calculator,
  Sun,
  Moon,
  Database,
  Download,
  Maximize2,
  Minimize2,
  CalendarDays,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  ChevronLeft,
  X,
  ArrowRight,
  ChartNoAxesColumn,
  Grid2x2,
}
export function icon(name: keyof typeof icons, size = 18) {
  const paths: IconNode = icons[name]
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('')}</svg>`
}
const marks: Record<Key, string> = {
  NDX: 'NDX',
  SPX: 'SPX',
  CSI300: '300',
  A500: 'A500',
  CSI500: '500',
  STAR: '科50',
  GOLD: 'Au',
  SILVER: 'Ag',
  CNY: '汇',
}
export function metrics(fields: [string, string, string?][]) {
  return `<div class="metrics">${fields.map(([name, val, cls]) => `<div><span>${term(name)}</span><strong class="${cls || ''}">${val}</strong></div>`).join('')}</div>`
}
export const button = (action: string, label: string, svg: keyof typeof icons) =>
  `<button class="icon" data-do="${action}" title="${label}" aria-label="${label}">${icon(svg, 18)}</button>`
export const options = (list: Record<string, string>, sel: string | number) =>
  Object.entries(list)
    .map(
      ([k, name]) => `<option value="${esc(k)}" ${k === String(sel) ? 'selected' : ''}>${esc(name)}</option>`,
    )
    .join('')
export function returnsView(asset: Key, full: boolean, offset: number, xs: Series = prices[asset]) {
  const years = calendar(xs, 4),
    months = calendar(xs, 7)
  const all = Object.keys(years).reverse(),
    recent = full ? all : all.slice(offset, offset + 6)
  const first = xs[0][0].slice(0, 4)
  const monthYears = full && Object.keys(months).some((m) => m.startsWith(first)) ? [...all, first] : recent
  const through = last(xs)[0],
    current = through.slice(0, 7)
  const today = new Date().toISOString().slice(0, 10)
  const ongoing = through.slice(0, 4) === today.slice(0, 4) || through.slice(5) < '12-28'
  const partial = shift(current + '-01', 1) > today || Number(through.slice(8)) < 27
  const link = (target: string) =>
    full
      ? `<button class="link" data-go="2" data-tab="calendar" data-target="${target}">${target === 'annual' ? '年度收益' : '月度热力图'} ${icon('ArrowRight', 14)}</button>`
      : `<button class="link" data-go="2" data-tab="calendar" data-target="${target}">查看全部 ${icon('ChevronRight', 14)}</button>`
  const annualColor = returnScale('year'),
    monthlyColor = returnScale('month')
  const card = (y: string) => {
    const v = years[y],
      label = ongoing && y === all[0] ? '<small>至 ' + through.slice(5) + '</small>' : ''
    const prices = xs.slice(Math.max(0, floorIndex(xs, +y - 1 + '-12-31')), floorIndex(xs, y + '-12-31') + 1)
    return `<button class="year ${tone(v)}" style="--heat:${annualColor(v)}" data-year="${y}" title="查看 ${y} 年行情"><span>${y}${label}</span><strong>${percent(v)}</strong><small class="ydd">最大回撤 ${percent(declines(prices).worst)}</small>${spark(
      prices,
      tone(v),
    )}</button>`
  }
  const cell = (v: number, key: string, annual = false) => {
    return v === undefined
      ? '<td>—</td>'
      : `<td class="${tone(v)}" style="--heat:${annual ? annualColor(v) : monthlyColor(v)}" title="${percent(v)}"><button data-calendar="${key}">${num(v * 100, 1)}${key === current && partial ? '*' : ''}</button></td>`
  }
  const table = monthYears
    .map(
      (y) =>
        `<tr id="month-${y}"><th>${y}</th>${Array.from({ length: 12 }, (_, i) => {
          const key = y + '-' + String(i + 1).padStart(2, '0')
          return cell(months[key], key)
        }).join('')}${cell(years[y], y, true)}</tr>`,
    )
    .join('')
  const pageControls = full
    ? ''
    : `<div class="pager">${button('older', '更早六年', 'ChevronLeft')}<span>${last(recent)} – ${recent[0]}</span>${button('newer', '更近六年', 'ChevronRight')}</div>`
  return `<div class="returns ${full ? 'full' : ''}">
   <section class="panel" id="annual"><div class="heading"><h2>${icon('ChartNoAxesColumn', 21)}年度收益</h2>${link(full ? 'monthly' : 'annual')}</div>
   <div class="years">${recent.map(card).join('')}</div>
   ${full ? '' : pageControls}</section>
   <section class="panel" id="monthly"><div class="heading"><h2>${icon('Grid2x2', 19)}月度收益热力图</h2>${full ? '<select aria-label="定位年份" name="jump">' + options(Object.fromEntries(monthYears.map((y) => [y, y + ' 年'])), monthYears[0]) + '</select>' : ''}${link(full ? 'annual' : 'monthly')}</div>
   <div class="scroll"><table class="heat"><thead><tr><th>年份</th>${Array.from({ length: 12 }, (_, i) => '<th>' + (i + 1) + '月</th>').join('')}<th>全年</th></tr></thead><tbody>${table}</tbody></table></div>
   <div class="legend"><span>% · 截至 ${through} ${partial ? '· * 未完月' : ''}</span><span>亏损</span><span class="gradient"></span><span>盈利</span></div></section></div>`
}
export function logo(k: Key) {
  return `<span class="logo" aria-hidden="true" style="--asset:var(--series-${keys.indexOf(k)})">${marks[k]}</span>`
}
export function coverage(xs: Series, months: number, dates?: string[]) {
  if (!xs.length) return '无有效记录'
  const [start] = xs[0],
    [end] = last(xs)
  const short = dates ? start > dates[0] || end < dates[1] : months > 0 && start > shift(end, -months)
  return (short ? '可用区间有限 · ' : '') + start + ' — ' + end
}
export const moneyDigits = (k: Key) => (k === 'CNY' ? 4 : k === 'SILVER' ? 3 : 2)
export const delta = (v: number, n = 2) => '<span class="' + tone(v) + '">' + percent(v, n) + '</span>'
export function tabs(field: string, items: Record<string, string>, value: string | number, cls = 'seg') {
  return (
    '<div class="' +
    cls +
    '">' +
    Object.entries(items)
      .map(
        ([key, title]) =>
          `<button data-${field}="${key}" class="${String(value) === key ? 'active' : ''}" aria-pressed="${String(value) === key}">${title}</button>`,
      )
      .join('') +
    '</div>'
  )
}
export function selector(k: Key, list = keys, field = 'asset') {
  return `<label class="picker">${logo(k)}<strong>${names[k]}</strong>${marks[k] === assets[k][1] ? '' : '<small>' + assets[k][1] + '</small>'}${icon('ChevronDown')}<select aria-label="切换资产" name="${field}">${options(Object.fromEntries(list.map((x) => [x, names[x]])), k)}</select></label>`
}

export function watchlist(active: Key, rank: number, cny: boolean) {
  const rows = keys.map((k) => {
    const q = quote(k, cny)
    const prior = q.xs[floorIndex(q.xs, +q.day.slice(0, 4) - 1 + '-12-31')]
    const change = rank === 2 ? (prior ? ratio(prior[1], q.value) : NaN) : q.change
    const hint = q.state
      ? q.state.includes('较早')
        ? '较早'
        : q.state.includes('查询')
          ? '查询'
          : '留用'
      : q.kind.slice(0, 2)
    const info = (cny && isMetal(k) ? '元/克 · ' : '') + hint + ' ' + q.day.slice(5)
    return {
      change,
      row: `<button class="watchrow ${active === k ? 'chosen' : ''}" data-asset="${k}" aria-pressed="${active === k}" title="${names[k]} · ${q.source} ${q.kind} ${q.observed} · ${rank === 2 ? '较上年末' : q.baseline} · 近60个日线报价">${logo(k)}<span class="wt">${names[k]}<small>${info}</small></span>${spark(q.xs.slice(-60), tone(change))}<span class="wq"><b>${num(q.value, moneyDigits(k))}</b>${delta(change)}</span></button>`,
    }
  })
  if (rank) rows.sort((a, b) => b.change - a.change)
  return `<aside class="panel watch"><div class="heading"><h2>${icon('Globe2', 20)}九项资产</h2><div class="controls"><button class="plain" data-do="rank">${['默认顺序', '参考涨跌', '年内涨跌'][rank]} ${icon('ArrowUpDown', 14)}</button><button class="plain" data-do="refresh" aria-label="刷新行情" ${loading ? 'disabled' : ''}>${icon('RefreshCw', 15)}</button></div></div><div class="watchbody">${rows.map((x) => x.row).join('')}</div><button class="watchfoot" data-do="sources">${icon('Clock', 13)}近 60 个日线报价 · ${loading ? '查询中' : '行情与基准说明'} ${icon('ChevronRight', 14)}</button></aside>`
}
export const note = (body: string) =>
  '<div class="note">' + icon('CircleHelp', 17) + '<div>' + body + '</div></div>'
export const section = (title: string, body: string, control = '') =>
  `<section class="panel"><div class="heading"><h2>${title}</h2>${control}</div>${body}</section>`
export function table(head: string[], rows: string[][], cls = '') {
  return (
    '<div class="scroll"><table class="' +
    cls +
    '"><thead><tr>' +
    head.map((h) => '<th>' + term(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>'
  )
}
export const warn = (s: string) => '<div class="empty">' + esc(s) + '</div>'

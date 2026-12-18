import {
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
import { type Series, last, calendar, ratio } from './finance.ts'
import { percent, num, spark, returnScale, tone, esc } from './chart.ts'
import { assets, names, prices, keys, latest, type Key } from './data.ts'
const marketColors: IconNode = [
  ['path', { d: 'M6.5 20V4m-4 4 4-4 4 4', stroke: 'var(--up)', 'stroke-width': '2.4' }],
  ['path', { d: 'M17.5 4v16m-4-4 4 4 4-4', stroke: 'var(--down)', 'stroke-width': '2.4' }],
]
const icons = {
  marketColors,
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
const logos: Partial<Record<Key, string>> = {
  NDX: '<path fill="#26c7ed" d="M1 25 7 7h7L8 25ZM21 4h7l-6 18h-7z"/><path d="M8 7h6l8 15h-7Z" fill="#118bb8"/>',
  SPX: '<rect x="1" y="2" width="27" height="25" rx="5" fill="#eb394c"/><text x="14.5" y="18.5" fill="#fff" text-anchor="middle" font-size="11.5" letter-spacing="-.7" font-weight="850">S&amp;P</text>',
  GOLD: '<path d="M5 10 18 4l6 1 4 7-14 7-13-2Z" fill="#c7840a"/><path d="M5 10 18 4l6 1-13 6Z" fill="#fff0a6"/><path d="m11 11 13-6 4 7-14 7Z" fill="#f7b926"/><path d="m5 10 6 1 3 8-13-2Z" fill="#ffd566"/><path d="m1 21 13 2 14-7v4l-14 7-13-2Z" fill="#f8bb30"/>',
  CNY: '<circle cx="11" cy="11" r="10" fill="#8d72fa"/><circle cx="19" cy="19" r="10" fill="#b49aff" stroke="var(--panel)" stroke-width="1.4"/><path d="M13 7c-5-2-7 3-3 4l1 .3M11 5v2M16 15l3 4 3-4m-3 4v5m-3-4h6m-6 2h6" stroke="white" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
}
export function metrics(fields: [string, string, string?][]) {
  return `<div class="metrics">${fields.map(([name, val, cls]) => `<div><span>${name}</span><strong class="${cls || ''}">${val}</strong></div>`).join('')}</div>`
}
export const button = (action: string, label: string, svg: keyof typeof icons) =>
  `<button class="icon" data-do="${action}" title="${label}" aria-label="${label}">${icon(svg, 18)}</button>`
export const options = (list: Record<string, string>, sel: string | number) =>
  Object.entries(list)
    .map(([k, name]) => `<option value="${k}" ${k === String(sel) ? 'selected' : ''}>${name}</option>`)
    .join('')
export function returnsView(asset: Key, full: boolean, offset: number, xs: Series = prices[asset]) {
  const years = calendar(xs, 4),
    months = calendar(xs, 7)
  const all = Object.keys(years).reverse(),
    recent = full ? all : all.slice(offset, offset + 6)
  const first = xs[0][0].slice(0, 4)
  const monthYears = full && Object.keys(months).some((m) => m.startsWith(first)) ? [...all, first] : recent
  const ongoing = last(xs)[0].slice(5) < '12-28'
  const link = (target: string) =>
    full
      ? `<button class="link" data-go="2" data-tab="calendar" data-target="${target}">${target === 'annual' ? '年度收益' : '月度热力图'} ${icon('ArrowRight', 14)}</button>`
      : `<button class="link" data-go="2" data-tab="calendar" data-target="${target}">查看全部 ${icon('ChevronRight', 14)}</button>`
  const annualColor = returnScale('year'),
    monthlyColor = returnScale('month')
  const card = (y: string) => {
    const v = years[y],
      label = ongoing && y === all[0] ? '<small>至今</small>' : ''
    const prices = xs.filter(([d]) => d.startsWith(y))
    return `<button class="year ${tone(v)}" style="--heat:${annualColor(v)}" data-year="${y}" title="查看 ${y} 年行情"><span>${y}${label}</span><strong>${percent(v)}</strong>${spark(
      prices,
      tone(v),
    )}</button>`
  }
  const cell = (v: number, annual = false) => {
    return v === undefined
      ? '<td>—</td>'
      : `<td class="${tone(v)}" style="--heat:${annual ? annualColor(v) : monthlyColor(v)}" title="${percent(v)}">${num(v * 100, 1)}</td>`
  }
  const table = monthYears
    .map(
      (y) =>
        `<tr><th>${y}</th>${Array.from({ length: 12 }, (_, i) => cell(months[y + '-' + String(i + 1).padStart(2, '0')])).join('')}${cell(years[y], true)}</tr>`,
    )
    .join('')
  const pageControls = full
    ? ''
    : `<div class="pager">${button('older', '更早六年', 'ChevronLeft')}<span>${last(recent)} – ${recent[0]}</span>${button('newer', '更近六年', 'ChevronRight')}</div>`
  return `<div class="returns ${full ? 'full' : ''}">
   <section class="panel" id="annual"><div class="heading"><h2>${icon('ChartNoAxesColumn', 21)}年度收益</h2>${link(full ? 'monthly' : 'annual')}</div>
   <div class="years">${recent.map(card).join('')}</div>
   ${full ? '' : pageControls}</section>
   <section class="panel" id="monthly"><div class="heading"><h2>${icon('Grid2x2', 19)}月度收益热力图</h2>${link(full ? 'annual' : 'monthly')}</div>
   <div class="scroll"><table class="heat"><thead><tr><th>年份</th>${Array.from({ length: 12 }, (_, i) => '<th>' + (i + 1) + '月</th>').join('')}<th>全年</th></tr></thead><tbody>${table}</tbody></table></div>
   <div class="legend"><span>单位 %</span><span>亏损</span><span class="gradient"></span><span>盈利</span></div></section></div>`
}
export function logo(k: Key) {
  const metal =
    k === 'SILVER'
      ? logos.GOLD!.replace(
          /#[\da-f]{6}/gi,
          (c) =>
            ({
              '#c7840a': '#788ba5',
              '#fff0a6': '#e4edfc',
              '#f7b926': '#adbed6',
              '#ffd566': '#c6d6e9',
              '#f8bb30': '#98a9c2',
            })[c] || c,
        )
      : null
  const badge =
    logos[k] ||
    metal ||
    `<rect x="1" y="1" width="28" height="28" rx="8" fill="${assets[k][3]}"/><text x="15" y="18.8" font-size="${k === 'A500' ? 9 : 11}" text-anchor="middle" font-weight="800" fill="white">${({ CSI300: '300', CSI500: '500', STAR: '50', A500: 'A500' } as Record<string, string>)[k]}</text>`
  return '<svg class="logo" viewBox="0 0 30 30" aria-hidden="true">' + badge + '</svg>'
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
  return `<label class="picker">${logo(k)}<strong>${names[k]}</strong><small>${assets[k][1]}</small>${icon('ChevronDown')}<select aria-label="切换资产" name="${field}">${options(Object.fromEntries(list.map((x) => [x, names[x]])), k)}</select></label>`
}
export function watchlist(active: Key, year = false) {
  return `<aside class="panel watch"><div class="heading"><h2>${icon('Globe2', 20)}全球市场</h2><button class="plain" data-do="rank">${year ? '年内涨跌' : '日涨跌'} ${icon('ArrowUpDown', 14)}</button></div><div class="watchbody">${keys
    .map((k) => {
      const xs = prices[k],
        [d, v, p] = latest[k],
        change = year
          ? ratio(xs.filter(([s]) => s.slice(0, 4) < d.slice(0, 4)).at(-1)![1], last(xs)[1])
          : ratio(p, v)
      return `<button class="watchrow ${active === k ? 'chosen' : ''}" data-asset="${k}" aria-pressed="${active === k}" title="${names[k]} · 北京时间 ${d.slice(0, 16).replace('T', ' ')} · 近60个日线报价">${logo(k)}<span class="wt">${names[k]}<small>${assets[k][1]}</small></span>${spark(xs.slice(-60), tone(change))}<span class="wq">${num(v, moneyDigits(k))}${delta(change)}</span></button>`
    })
    .join(
      '',
    )}</div><button class="watchfoot" data-do="sources">${icon('Clock', 13)}延时报价 · 北京时间 ${Object.values(
    latest,
  )
    .map((r) => r[0])
    .sort()
    .at(-1)!
    .slice(5, 16)
    .replace('T', ' ')} ${icon('ChevronRight', 14)}</button></aside>`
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
    head.map((h) => '<th>' + h + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>'
  )
}
export const warn = (s: string) => '<div class="empty">' + esc(s) + '</div>'

import {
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
  Info,
  ExternalLink,
  Check,
  type IconNode,
} from 'lucide'
import { type Series, last, calendar, ratio } from './finance.ts'
import { percent, num, spark } from './chart.ts'
const marketColors: IconNode = [
  ['path', { d: 'M6.5 20V4m-4 4 4-4 4 4', stroke: 'var(--up)', 'stroke-width': '2.4' }],
  ['path', { d: 'M17.5 4v16m-4-4 4 4 4-4', stroke: 'var(--down)', 'stroke-width': '2.4' }],
]
const icons = {
  marketColors,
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
  Info,
  ExternalLink,
  Check,
}
export function icon(name: keyof typeof icons, size = 17) {
  const paths: IconNode = icons[name]
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths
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
export const brand = `<svg width="36" height="34" viewBox="0 0 36 34" fill="none" aria-hidden="true">
<path d="M1 29 13 6h7L8 29Z" fill="#80c4ff"/><path d="M12 29 26 2h8L20 29Z" fill="#428aff"/><path d="m23 23 4-8 8 14h-9Z" fill="#2863ed"/></svg>长线视界`
const logos = {
  NDX: '<path fill="#26c7ed" d="M1 25 7 7h7L8 25ZM21 4h7l-6 18h-7z"/><path d="M8 7h6l8 15h-7Z" fill="#118bb8"/>',
  SPX: '<rect x="1" y="2" width="27" height="25" rx="5" fill="#eb394c"/><text x="14.5" y="18.5" fill="#fff" text-anchor="middle" font-size="11.5" letter-spacing="-.7" font-weight="850">S&amp;P</text>',
  GOLD: '<path d="M5 10 18 4l6 1 4 7-14 7-13-2Z" fill="#c7840a"/><path d="M5 10 18 4l6 1-13 6Z" fill="#fff0a6"/><path d="m11 11 13-6 4 7-14 7Z" fill="#f7b926"/><path d="m5 10 6 1 3 8-13-2Z" fill="#ffd566"/><path d="m1 21 13 2 14-7v4l-14 7-13-2Z" fill="#f8bb30"/>',
  CNY: '<circle cx="11" cy="11" r="10" fill="#8d72fa"/><circle cx="19" cy="19" r="10" fill="#b49aff" stroke="var(--panel)" stroke-width="1.4"/><path d="M13 7c-5-2-7 3-3 4l1 .3M11 5v2M16 15l3 4 3-4m-3 4v5m-3-4h6m-6 2h6" stroke="white" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
}
export type Key = keyof typeof logos
export const keys = Object.keys(logos) as Key[]
export const names = { NDX: '纳斯达克100', SPX: '标普500', GOLD: '黄金', CNY: '美元兑人民币' }
export const symbols = { NDX: 'NDX', SPX: 'SPX', GOLD: 'XAU/USD', CNY: 'USD/CNY' }
export const titles = {
  NDX: '纳斯达克100指数',
  SPX: '标普500指数',
  GOLD: '伦敦黄金午后定盘价',
  CNY: '美元兑人民币汇率',
}
export const colors = { NDX: 'var(--blue)', SPX: '#ff7784', GOLD: '#f3b43f', CNY: '#a68afb' }
export const prices: Record<Key, Series> = JSON.parse(document.querySelector('#data')!.textContent!)
export const precision = (key: Key) => (key === 'CNY' ? 4 : 2)
export const tone = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '')
export function cards(active: Key) {
  return (
    '<div class="cards">' +
    keys
      .map((key) => {
        const series = prices[key],
          [date, p] = last(series),
          prev = series.at(-2)![1],
          change = ratio(prev, p),
          c = tone(change)
        return `<button class="asset ${active === key ? 'selected' : ''}" data-asset="${key}" aria-pressed="${active === key}" title="${titles[key]} · ${date} · 近60个报价日">
      <span class="asset-name"><svg width="26" height="26" viewBox="0 0 30 30" aria-hidden="true">${logos[key]}</svg>${names[key]}<small>${symbols[key]}</small>${date !== last(prices[active])[0] ? '<time>' + date.slice(5).replace('-', '/') + '</time>' : ''}</span>
      <strong>${num(p, precision(key))}</strong>
      <span class="change ${c}">${change ? icon(change > 0 ? 'ArrowUpRight' : 'ArrowDownRight', 16) : ''}${percent(change)}<span>${change > 0 ? '+' : ''}${num(p - prev, precision(key))}</span></span>
      ${spark(series.slice(-60), c ? 'var(--' + c + ')' : 'var(--muted)', 's' + key)}
    </button>`
      })
      .join('') +
    '</div>'
  )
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
export function returnsView(asset: Key, full: boolean, offset: number) {
  const xs = prices[asset],
    years = calendar(xs, 4),
    months = calendar(xs, 7)
  const all = Object.keys(years).reverse(),
    recent = full ? all : all.slice(offset, offset + 6)
  const first = xs[0][0].slice(0, 4)
  const monthYears = full && Object.keys(months).some((m) => m.startsWith(first)) ? [...all, first] : recent
  const ongoing = last(xs)[0].slice(5) < '12-28'
  const link = (target: string) =>
    full
      ? `<button class="link" data-go="1" data-target="${target}">${target === 'annual' ? '年度收益' : '月度热力图'} ${icon('ArrowRight', 14)}</button>`
      : `<button class="link" data-go="1" data-target="${target}">查看全部 ${icon('ChevronRight', 14)}</button>`
  const card = (y: string) => {
    const v = years[y],
      label = ongoing && y === all[0] ? '<small>至今</small>' : ''
    const prices = xs.filter(([d]) => d.startsWith(y))
    return `<button class="year ${tone(v)}" data-year="${y}" title="查看 ${y} 年行情"><span>${y}${label}</span><strong>${percent(v)}</strong>${spark(
      prices.filter((_, i) => i % 4 === 0 || i === prices.length - 1),
      'currentColor',
      'a' + y,
    )}</button>`
  }
  const cell = (v: number, annual = false) => {
    const intensity = Math.min(1, Math.abs(v) / (annual ? 0.38 : 0.11))
    return v === undefined
      ? '<td>—</td>'
      : `<td class="${tone(v)}" style="--alpha:${(10 + intensity * 61).toFixed(1)}%" title="${percent(v)}">${num(v * 100, 1)}</td>`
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
   <section id="annual"><div class="heading"><h2>${icon('ChartNoAxesColumn', 21)}年度收益</h2>${link(full ? 'monthly' : 'annual')}</div>
   <div class="years">${recent.map(card).join('')}</div>
   ${full ? '' : pageControls}</section>
   <section id="monthly"><div class="heading"><h2>${icon('Grid2x2', 19)}月度收益热力图</h2>${link(full ? 'annual' : 'monthly')}</div>
   <div class="scroll"><table class="heat"><thead><tr><th>年份</th>${Array.from({ length: 12 }, (_, i) => '<th>' + (i + 1) + '月</th>').join('')}<th>全年</th></tr></thead><tbody>${table}</tbody></table></div>
   <div class="legend"><span>单位 %</span><span>亏损</span><span class="gradient"></span><span>盈利</span></div></section></div>`
}

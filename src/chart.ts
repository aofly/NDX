import { last, type Series } from './finance.ts'
export const num = (v: number, n = 2) =>
  Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: n, minimumFractionDigits: n }) : '—'
export const percent = (v: number, n = 2, sign = true) =>
  Number.isFinite(v) ? (sign && v > 0 ? '+' : '') + num(v * 100, n) + '%' : '—'
export type Line = { name: string; color: string; rows: Series; dash?: boolean }
export type Chart = {
  lines: Line[]
  log?: boolean
  pct?: boolean
  fill?: boolean
  tag?: boolean
  precision?: number
  zero?: boolean
}
const compact = (x: number) => Math.round(x * 10) / 10
export function spark(rows: Series, color: string, id: string) {
  const vs = rows.map((r) => r[1])
  const lo = Math.min(...vs),
    spread = Math.max(...vs) - lo || 1
  const points = vs
    .map((p, i) => compact((114 * i) / (vs.length - 1)) + ',' + compact(36 - ((p - lo) / spread) * 32))
    .join(' ')
  return `<svg viewBox="0 0 115 48" preserveAspectRatio="none" class="spark" aria-hidden="true">
    <defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <polygon points="0,48 ${points} 114,48" fill="url(#${id})"/><polyline fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="1.75" vector-effect="non-scaling-stroke" points="${points}"/></svg>`
}
function scale(lo: number, hi: number, count: number) {
  const rough = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(rough))
  const step = mag * ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v >= rough / mag) ?? 10)
  const ticks = []
  for (let i = Math.ceil(lo / step); i <= Math.floor(hi / step); i++) ticks.push(i * step)
  return { ticks, step }
}
export function draw(el: HTMLElement, spec: Chart) {
  const { lines, log, pct, fill, tag, zero, precision = 2 } = spec
  const w = el.clientWidth,
    h = el.clientHeight
  if (w < 100 || h < 90) return
  const small = w < 600,
    rows = lines[0].rows
  const fmt = (p: number) => (pct ? percent(p) : num(p, precision))
  const start = Date.parse(rows[0][0]),
    end = Date.parse(last(rows)[0])
  const t = (v: number) => (log ? Math.log10(v) : v)
  const values = lines.flatMap((l) => l.rows.map((r) => t(r[1])))
  let min = Math.min(...values),
    max = Math.max(...values)
  if (zero) {
    min = Math.min(min, 0)
    max = Math.max(max, 0)
  }
  const spread = max - min || Math.abs(max) * 0.02 || 1
  const lo = min - 0.065 * spread,
    hi = max + 0.075 * spread
  const mult = pct ? 100 : 1
  const { ticks, step } = scale(lo * mult, hi * mult, h / 52)
  let places = 0
  while (places < 6 && Math.abs(step * 10 ** places - Math.round(step * 10 ** places)) > 1e-6) places++
  const labels = ticks.map((k) =>
    log
      ? num(10 ** k, Math.max(0, Math.min(4, 1 - Math.floor(Math.log10(10 ** k * step)))))
      : num(k, places) + (pct ? '%' : ''),
  )
  const left = 12 + Math.max(...labels.map((l) => l.length)) * (small ? 6.1 : 7.1)
  const right = w - (tag && !small ? 81 : 8),
    bottom = h - 30
  const x = (d: string) => compact(left + ((right - left) * (Date.parse(d) - start)) / (end - start))
  const y = (v: number) => compact(6 + ((hi - v) * (bottom - 6)) / (hi - lo))
  const color = lines[0].color
  let svg = `<svg width="${w}" height="${h}" aria-hidden="true"><defs>
    <linearGradient id="wash" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".34"/><stop offset="1" stop-color="${color}" stop-opacity=".015"/></linearGradient></defs>`
  ticks.forEach((k, i) => {
    const a = y(k / mult)
    svg += `<path stroke="var(--grid)" stroke-dasharray="4 4" d="M${left} ${a}H${right}"/><text x="${left - 12}" y="${a + 4}" text-anchor="end">${labels[i]}</text>`
  })
  const years = (end - start) / 31556952000
  const slots = Math.max(2, Math.floor((right - left) / (small ? 77 : 90)))
  const dates: string[] = []
  if (years > 2) {
    const stride = Math.ceil((years - 0.02) / slots)
    for (let year = +rows[0][0].slice(0, 4) + 1; year <= +last(rows)[0].slice(0, 4); year += stride)
      dates.push(year + '-01-01')
  } else {
    for (let i = 0; i < slots; i++) dates.push(rows[Math.round(((rows.length - 1) * i) / (slots - 1))][0])
  }
  for (const d of dates) {
    const a = x(d)
    const label = years > 2 ? d.slice(0, 4) : years > 0.65 ? d.slice(0, 7) : d.slice(5)
    svg += `<text x="${Math.min(w - 1 - label.length * 3.4, a)}" y="${h - 4}" text-anchor="middle">${label}</text>`
  }
  if (zero) svg += `<path stroke="var(--muted)" opacity=".55" d="M${left} ${y(0)}H${right}"/>`
  lines.forEach(({ color, rows, dash }, i) => {
    if (!rows.length) return
    const path = 'M' + rows.map(([d, p]) => x(d) + ',' + y(t(p))).join(' ')
    if (fill && !i) svg += `<path d="${path}V${bottom}H${left}Z" fill="url(#wash)"/>`
    svg += `<path d="${path}" stroke="${color}" fill="none" stroke-width="${i ? 1.55 : 2}" stroke-linejoin="round" ${dash ? 'stroke-dasharray="5 3"' : ''}/>`
  })
  if (tag) {
    const v = last(rows)[1],
      a = y(t(v))
    if (!small)
      svg += `<path d="M${left} ${a}H${right + 7}" stroke="${color}" stroke-dasharray="4 4" opacity=".65"/><rect x="${right + 6}" y="${a - 12}" width="75" height="24" rx="5" fill="var(--tag)"/><text style="fill:white;font-weight:600" x="${right + 43.5}" y="${a + 4}" text-anchor="middle">${fmt(v)}</text>`
    svg += `<circle cx="${right}" cy="${a}" r="8" fill="${color}" fill-opacity=".22"/><circle cx="${right}" cy="${a}" r="4" stroke="var(--panel)" stroke-width="1.5" fill="${color}"/>`
  }
  el.innerHTML = svg + '<g id="pointer"></g></svg><div class="tip" hidden></div>'
  const tip = el.querySelector<HTMLElement>('.tip')!,
    cursor = el.querySelector('#pointer')!
  const lookup = lines.map((l) => new Map(l.rows))
  let idx = rows.length - 1
  function show() {
    const d = rows[idx][0],
      a = x(d)
    cursor.innerHTML = `<path stroke="var(--muted)" stroke-dasharray="4 4" d="M${a} 4V${bottom}"/>`
    tip.innerHTML = '<b>' + d + '</b>'
    lines.forEach((line, i) => {
      const val = lookup[i].get(d)
      if (val === undefined) return
      cursor.innerHTML += `<circle cx="${a}" cy="${y(t(val))}" r="4" stroke="var(--panel)" fill="${line.color}"/>`
      tip.innerHTML += `<div><span><i style="background:${line.color}"></i>${line.name}</span><strong>${fmt(val)}</strong></div>`
    })
    tip.hidden = false
    tip.style.left = Math.max(0, a + tip.offsetWidth + 15 > w ? a - tip.offsetWidth - 12 : a + 12) + 'px'
  }
  el.onpointermove = (e) => {
    const target = e.clientX - el.getBoundingClientRect().left
    let a = 0,
      b = rows.length - 1
    while (a < b) {
      const mid = (a + b) >> 1
      if (x(rows[mid][0]) < target) a = mid + 1
      else b = mid
    }
    idx = a > 0 && target - x(rows[a - 1][0]) < x(rows[a][0]) - target ? a - 1 : a
    show()
  }
  el.onpointerdown = el.onpointermove
  el.onpointerleave = (e) => {
    if (e.pointerType !== 'touch') {
      tip.hidden = true
      cursor.innerHTML = ''
    }
  }
  el.onblur = () => {
    tip.hidden = true
    cursor.innerHTML = ''
  }
  el.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      idx = Math.min(rows.length - 1, Math.max(0, idx + (e.key === 'ArrowLeft' ? -1 : 1)))
      show()
    }
  }
}

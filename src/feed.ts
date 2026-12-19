import type { Key } from './data.ts'

export const codes = {
  NDX: 'us.NDX',
  SPX: 'us.INX',
  CSI300: 'sh000300',
  A500: 'sh000510',
  CSI500: 'sh000905',
  STAR: 'sh000688',
}
export type Quote = {
  day: string
  observed: string
  value: number
  base?: number
  source: string
  kind: string
  collected: string
}
export const isoDay = (date: Date) => date.toISOString().slice(0, 10)
export function validDay(day: string) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) && isoDay(new Date(day)) === day
}
const positive = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0
export function accept(q: Quote, history: [string, number], now = Date.now()) {
  const age = now - Date.parse(q.day)
  return (
    validDay(q.day) &&
    age >= -86400000 &&
    age < 8 * 86400000 &&
    q.day >= history[0] &&
    positive(q.value) &&
    (q.base === undefined || (positive(q.base) && Math.abs(q.value / q.base - 1) < 0.35)) &&
    (Date.parse(q.day) - Date.parse(history[0]) > 8 * 86400000 || Math.abs(q.value / history[1] - 1) < 0.35)
  )
}
export function parseIndices(text: string, collected: string) {
  const out: Partial<Record<Key, Quote>> = {}
  for (const key of Object.keys(codes) as (keyof typeof codes)[]) {
    const code = codes[key],
      us = code.startsWith('us')
    const rows = text
      .split(/;|\n/)
      .map((x) => x.trim())
      .filter((x) => x.startsWith('v_' + code + '="'))
    if (rows.length !== 1) continue
    if (!rows[0].endsWith('"')) continue
    const fields = rows[0].slice(0, -1).split('~')
    if (fields[2] !== code.slice(2)) continue
    const t = fields[30]?.replace(/[ :\-]/g, '')
    if (!/^\d{8}([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(t)) continue
    const day = t.slice(0, 4) + '-' + t.slice(4, 6) + '-' + t.slice(6, 8)
    const time = t.slice(8, 10) + ':' + t.slice(10, 12)
    const local = new Intl.DateTimeFormat('sv-SE', {
      timeZone: us ? 'America/New_York' : 'Asia/Shanghai',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(collected))
    if (day + ' ' + time > local || !validDay(day) || [0, 6].includes(new Date(day).getUTCDay())) continue
    const value = Number(fields[3]),
      base = Number(fields[4])
    if (
      !positive(value) ||
      !positive(base) ||
      !fields[32] ||
      !(Math.abs(100 * (value / base - 1) - Number(fields[32])) < 0.08)
    )
      continue
    out[key] = {
      value,
      base,
      day,
      observed: day + ' ' + time + (us ? ' 美东' : ' 北京'),
      source: '腾讯行情',
      kind: time >= (us ? '16:00' : '15:00') ? '收盘参考' : '延迟参考',
      collected,
    }
  }
  return out
}
export function parseMetal(json: Record<string, unknown>, symbol: string, collected: string): Quote {
  const { price, updatedAt } = json
  if (
    json.symbol !== symbol ||
    json.currency !== 'USD' ||
    !positive(price) ||
    typeof updatedAt !== 'string' ||
    !updatedAt.endsWith('Z') ||
    Date.parse(updatedAt) > Date.parse(collected) + 120000 ||
    !Number.isFinite(Date.parse(updatedAt))
  )
    throw Error('金属数据异常')
  const day = updatedAt.slice(0, 10)
  return {
    value: price,
    day,
    observed: updatedAt.slice(0, 16).replace('T', ' ') + ' UTC',
    kind: '现货参考',
    source: 'Gold API',
    collected,
  }
}
export function parseFx(
  rows: { base: string; quote: string; date: string; rate: number }[],
  collected: string,
): Quote {
  if (
    !Array.isArray(rows) ||
    rows.length < 2 ||
    rows.some(
      (r, i) =>
        r.base !== 'USD' ||
        r.quote !== 'CNY' ||
        !validDay(r.date) ||
        !positive(r.rate) ||
        r.rate < 3 ||
        r.rate > 12 ||
        r.date > collected.slice(0, 10) ||
        (i && rows[i - 1].date >= r.date),
    )
  )
    throw Error('汇率数据异常')
  const { date, rate } = rows.at(-1)!
  return {
    day: date,
    observed: date,
    value: rate,
    base: rows.at(-2)!.rate,
    source: 'ECB · Frankfurter',
    kind: '日度参考',
    collected,
  }
}

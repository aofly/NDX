import { prices, keys, equities, convert, h10, type Key } from './data.ts'
import { last, days, ratio, type Series } from './finance.ts'
import { accept, codes, isoDay, parseFx, parseIndices, parseMetal, type Quote } from './feed.ts'

export const isMetal = (key: Key) => key === 'GOLD' || key === 'SILVER'
export const ounce = 31.1034768
export const historyKind = (k: Key, d: string) =>
  k === 'GOLD'
    ? '伦敦午后基准'
    : k === 'SILVER'
      ? '现货日线'
      : k === 'CNY'
        ? d > h10
          ? 'ECB 交叉汇率'
          : '纽约午间汇率'
        : '历史收盘'
const metalHistory = new Map<Key, Series>()
export function chartHistory(k: Key, cny: boolean) {
  if (!isMetal(k) || !cny) return prices[k]
  if (!metalHistory.has(k))
    metalHistory.set(
      k,
      convert(k, 'CNY', false).map(([d, p]) => [d, p / ounce]),
    )
  return metalHistory.get(k)!
}
type Entry = { quote?: Quote; error?: string; attempt?: string }
export const store = Object.fromEntries(keys.map((k) => [k, {}])) as Record<Key, Entry>
export let loading = false
let lastMetalRequest = 0
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function request(url: string) {
  const res = await fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(7500),
  })
  if (!res.ok) throw Error('请求失败')
  return res
}
async function collect(group: Key[], job: () => Promise<Partial<Record<Key, Quote>>>) {
  let data: Partial<Record<Key, Quote>> = {}
  try {
    data = await job()
  } catch {}
  for (const k of group) {
    const item = store[k],
      q = data[k]
    item.attempt = new Date().toISOString()
    if (q && accept(q, last(prices[k])) && (!item.quote || q.observed >= item.quote.observed)) {
      item.quote = q
      item.error = undefined
    } else item.error = !navigator.onLine ? '离线' : q ? '数据较早或异常' : '获取失败'
  }
}
const now = () => new Date().toISOString()
export async function refresh(notify: () => void) {
  if (loading) return
  loading = true
  notify()
  await Promise.all([
    collect(equities, async () => {
      const response = await request('https://qt.gtimg.cn/q=' + Object.values(codes).join(','))
      return parseIndices(new TextDecoder('gb18030').decode(await response.arrayBuffer()), now())
    }).then(notify),
    collect(['CNY'], async () => {
      const from = isoDay(new Date(Date.now() - 14 * 86400000))
      const res = await request(
        'https://api.frankfurter.dev/v2/rates?base=USD&quotes=CNY&providers=ECB&from=' + from,
      )
      return { CNY: parseFx(await res.json(), now()) }
    }).then(notify),
    (async () => {
      for (const k of ['GOLD', 'SILVER'] as const) {
        await wait(Math.max(0, 1150 - (Date.now() - lastMetalRequest)))
        lastMetalRequest = Date.now()
        await collect([k], async () => {
          const symbol = k === 'GOLD' ? 'XAU' : 'XAG'
          const res = await request('https://api.gold-api.com/price/' + symbol)
          return { [k]: parseMetal(await res.json(), symbol, now()) }
        })
        notify()
      }
    })(),
  ])
  loading = false
  notify()
}
export function quote(k: Key, cny: boolean) {
  const xs = chartHistory(k, cny)
  const [date, close] = last(xs)
  const item = store[k],
    live = item.quote
  const fx = isMetal(k) && cny ? store.CNY.quote : undefined
  const converted = isMetal(k) && cny
  const usable = live && (!converted || (fx && Math.abs(days(fx.day, live.day)) <= 4))
  const value = usable ? live.value * (converted ? fx!.value / ounce : 1) : close
  const day = usable ? live.day : date
  const prev = usable ? (live.base ?? close) : xs.at(-2)![1]
  const baseline =
    usable && isMetal(k)
      ? '较 ' + date + ' ' + historyKind(k, date)
      : k === 'CNY'
        ? '较前次参考'
        : isMetal(k)
          ? '较前次历史值'
          : '较前收'
  const observed = usable ? live.observed : date
  const issue = item.error || (converted && store.CNY.error) || (live && !usable ? '折算时点不符' : '')
  const kind = usable ? live.kind : historyKind(k, date)
  const stale = days(day, isoDay(new Date())) > 4
  const state =
    (issue ? issue + (usable ? ' · 留用' : ' · 历史') : !usable && loading ? '查询中 · 历史' : '') +
    (stale ? ' 较早' : '')
  return {
    xs,
    value,
    prev,
    day,
    baseline,
    observed,
    kind,
    state,
    source: usable ? live.source : '历史归档',
    fx: usable ? fx : undefined,
    change: ratio(prev, value),
  }
}

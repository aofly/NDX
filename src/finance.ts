// A series contains sorted, unique ISO dates and strictly positive observations.
export type Row = [string, number]
export type Series = Row[]
export const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000
export const last = <T>(xs: T[]) => xs[xs.length - 1]
export const ratio = (a: number, b: number) => b / a - 1
export const annual = (a: Row, b: Row) => Math.pow(b[1] / a[1], 365.2425 / days(a[0], b[0])) - 1
export function shift(d: string, months: number) {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(
    Date.UTC(y, m - 1 + months, Math.min(day, new Date(Date.UTC(y, m + months, 0)).getUTCDate())),
  )
    .toISOString()
    .slice(0, 10)
}
export function floorIndex(xs: Series, at: string) {
  let lo = -1,
    hi = xs.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (xs[mid][0] <= at) lo = mid
    else hi = mid
  }
  return lo
}
export function range(xs: Series, months: number, dates?: string[]) {
  if (dates) return xs.filter(([d]) => d >= dates[0] && d <= dates[1])
  if (!xs.length || !months) return xs
  const end = last(xs)[0]
  const start = months === -1 ? +end.slice(0, 4) - 1 + '-12-31' : shift(end, -months)
  return xs.slice(Math.max(0, floorIndex(xs, start)))
}
export function moving(xs: Series, n: number) {
  let sum = 0
  const out: Series = []
  xs.forEach(([d, v], i) => {
    sum += v
    if (i >= n) sum -= xs[i - n][1]
    if (i >= n - 1) out.push([d, sum / n])
  })
  return out
}
type Episode = { start: string; bottom: string; end?: string; depth: number }
export function declines(xs: Series) {
  let peak = xs[0],
    current: Episode | undefined
  const episodes: Episode[] = []
  const curve = xs.map(([d, v]): Row => {
    if (v >= peak[1]) {
      if (current) current.end = d
      current = undefined
      peak = [d, v]
    }
    const depth = ratio(peak[1], v)
    if (depth < 0 && (!current || depth < current.depth)) {
      if (!current) {
        current = { start: peak[0], bottom: d, depth }
        episodes.push(current)
      }
      current.depth = depth
      current.bottom = d
    }
    return [d, depth]
  })
  episodes.sort((a, b) => a.depth - b.depth)
  return { curve, episodes, worst: episodes[0]?.depth ?? 0 }
}
export function stats(xs: Series) {
  const first = xs[0],
    end = last(xs)
  const returns = xs.slice(1).map(([, p], i) => ratio(xs[i][1], p))
  const avg = returns.reduce((a, b) => a + b, 0) / returns.length
  const vol = Math.sqrt((252 * returns.reduce((s, n) => s + (n - avg) ** 2, 0)) / (returns.length - 1))
  return {
    total: ratio(first[1], end[1]),
    cagr: days(first[0], end[0]) < 365 ? NaN : annual(first, end),
    dd: declines(xs).worst,
    vol,
    high: Math.max(...xs.map((r) => r[1])),
    low: Math.min(...xs.map((r) => r[1])),
  }
}
export function calendar(xs: Series, length: 4 | 7) {
  const closes = new Map<string, number>()
  for (const [d, v] of xs) closes.set(d.slice(0, length), v)
  const out: Record<string, number> = {}
  let previous = ''
  let prev: number | undefined
  for (const [period, price] of closes) {
    if (prev !== undefined && (length === 4 || shift(previous + '-01', 1).slice(0, 7) === period))
      out[period] = ratio(prev, price)
    previous = period
    prev = price
  }
  return out
}
export function rolling(xs: Series, years: number) {
  const out: Series = []
  for (const r of xs) {
    const i = floorIndex(xs, shift(r[0], -12 * years))
    if (i >= 0 && days(xs[i][0], shift(r[0], -12 * years)) <= 15) out.push([r[0], annual(xs[i], r)])
  }
  return out
}
export function align(sets: Series[]) {
  const maps = sets.map((s) => new Map(s))
  const dates = sets[0].map((r) => r[0]).filter((d) => maps.every((m) => m.has(d)))
  return maps.map((m) => dates.map((d): Row => [d, m.get(d)!]))
}
export function inCny(xs: Series, fx: Series) {
  const out: Series = []
  for (const [d, p] of xs) {
    const i = floorIndex(fx, d)
    if (i >= 0 && d <= last(fx)[0] && days(fx[i][0], d) <= 8) out.push([d, p * fx[i][1]])
  }
  return out
}
// All cash flows except the final liquidation are outflows. Solve the unique
// money-weighted rate in log space so returns close to -100% remain stable.
export function xirr(buys: Row[], end: Row) {
  if (!buys.length || buys[0][0] === end[0]) return NaN
  const terms = buys.map(([d, v]) => [days(d, end[0]) / 365, v])
  if (terms.at(-1)![0] === 0 && end[1] <= last(terms)[1]) return NaN
  let l = -50,
    h = 50
  let rate = 0
  for (let i = 0; i < 90; i++) {
    let net = -end[1],
      slope = 0
    for (const [t, v] of terms) {
      const flow = v * Math.exp(rate * t)
      net += flow
      slope += flow * t
    }
    if (Math.abs(net) < 1e-12 * end[1]) return Math.expm1(rate)
    if (net > 0) h = rate
    else l = rate
    const next = rate - net / slope
    rate = next > l && next < h ? next : (l + h) / 2
  }
  return NaN
}
export function simulate(xs: Series, amount: number, day: number, fee: number) {
  const buys: Series = [],
    cost: Series = [],
    value: Series = []
  let units = 0,
    paid = 0,
    month = ''
  for (const [d, p] of xs) {
    if (month !== d.slice(0, 7) && +d.slice(8) >= day) {
      month = d.slice(0, 7)
      units += (amount * (1 - fee)) / p
      paid += amount
      buys.push([d, amount])
    }
    if (paid) {
      cost.push([d, paid])
      value.push([d, units * p])
    }
  }
  return { buys, cost, value, paid, irr: xirr(buys, last(value)) }
}

export function correlation(a: Series, b: Series) {
  if (a.length !== b.length || a.length < 3) return NaN
  let sx = 0,
    sy = 0,
    xx = 0,
    yy = 0,
    xy = 0
  for (let i = 1; i < a.length; i++) {
    const x = ratio(a[i - 1][1], a[i][1]),
      y = ratio(b[i - 1][1], b[i][1])
    sx += x
    sy += y
    xx += x * x
    yy += y * y
    xy += x * y
  }
  const n = a.length - 1
  const vx = n * xx - sx * sx,
    vy = n * yy - sy * sy
  if (vx <= 0 || vy <= 0) return NaN
  return Math.max(-1, Math.min(1, (n * xy - sx * sy) / Math.sqrt(vx * vy)))
}
export function distribution(xs: Series) {
  const sorted = xs.filter((r) => Number.isFinite(r[1])).sort((a, b) => a[1] - b[1])
  if (!sorted.length) return
  const mid = sorted.length >> 1
  return {
    best: last(sorted),
    worst: sorted[0],
    median: sorted.length % 2 ? sorted[mid][1] : (sorted[mid][1] + sorted[mid - 1][1]) / 2,
    negative: sorted.filter((x) => x[1] < 0).length / sorted.length,
    positive: sorted.filter((x) => x[1] > 0).length / sorted.length,
  }
}
export function deflate(xs: Series, cpi: Series) {
  const map = new Map(cpi.map(([d, p]) => [d.slice(0, 7), p]))
  const adjusted: Series = []
  let base = 0
  for (const [d, p] of xs) {
    const c = map.get(d.slice(0, 7))
    if (!c) continue
    base ||= c
    adjusted.push([d, (p * base) / c])
  }
  return adjusted
}
export type Plan = {
  amount: number
  fee: number
  day: number
  frequency: 'day' | 'once' | 'week' | 'month' | 'quarter'
  rebalance: 'none' | 'year' | 'quarter'
  weights: number[]
}
export function invest(sets: Series[], plan: Plan, compact = false) {
  const { amount, fee, day, frequency, weights, rebalance } = plan
  const holdings = weights.map(() => 0)
  const value: Series = [],
    cost: Series = [],
    buys: Series = [],
    nav: Series = []
  let paid = 0,
    fees = 0,
    previous = 0,
    unit = 1,
    peak = 1,
    dd = 0,
    minLoss = 0,
    minRate = 0,
    under = '',
    longest = 0,
    recover = '',
    lossStart = '',
    rebalances = 0
  let period = '',
    next = '',
    year = '',
    ending = 0
  const prices = sets[0]
  for (let i = 0; i < prices.length; i++) {
    const d = prices[i][0],
      m = d.slice(0, 7),
      q = d.slice(0, 4) + 'Q' + Math.floor((+d.slice(5, 7) - 1) / 3)
    const current = frequency === 'quarter' ? q : m
    const due =
      frequency === 'day'
        ? true
        : frequency === 'once'
          ? !paid
          : frequency === 'week'
            ? d >= next
            : current !== period && +d.slice(8) >= day
    if (!paid && !due) continue
    let before = 0
    for (let j = 0; j < sets.length; j++) before += holdings[j] * sets[j][i][1]
    if (previous) unit *= before / previous
    const bucket = rebalance === 'year' ? d.slice(0, 4) : q
    let charge = 0
    if (rebalance !== 'none' && year && bucket !== year && sets.length > 1) {
      const turnover = holdings.reduce((a, h, j) => a + Math.abs(before * weights[j] - h * sets[j][i][1]), 0)
      charge = turnover * fee
      holdings.forEach((_, j) => (holdings[j] = ((before - charge) * weights[j]) / sets[j][i][1]))
      rebalances++
    }
    year = bucket
    const deposit = due ? amount : 0
    if (due) {
      period = current
      if (frequency === 'week') {
        do {
          next = new Date(Date.parse(next || d) + 7 * 86400000).toISOString().slice(0, 10)
        } while (next <= d)
      }
      buys.push([d, amount])
      paid += amount
      charge += amount * fee
      holdings.forEach((_, j) => (holdings[j] += (amount * (1 - fee) * weights[j]) / sets[j][i][1]))
    }
    ending = before + deposit - charge
    unit *= ending / (before + deposit)
    peak = Math.max(peak, unit)
    dd = Math.min(dd, unit / peak - 1)
    previous = ending
    fees += charge
    if (compact) continue
    value.push([d, ending])
    cost.push([d, paid])
    nav.push([d, unit])
    minLoss = Math.min(minLoss, ending - paid)
    minRate = Math.min(minRate, ending / paid - 1)
    if (ending < paid - 1e-7) under ||= d
    if (under) {
      const duration = days(under, d)
      if (duration >= longest) {
        longest = duration
        lossStart = under
        recover = ending >= paid - 1e-7 ? d : ''
      }
      if (ending >= paid - 1e-7) under = ''
    }
  }
  const irr = paid ? xirr(buys, [last(prices)[0], ending]) : NaN
  return {
    value,
    cost,
    buys,
    nav,
    paid,
    ending,
    fees,
    irr,
    dd,
    minLoss,
    minRate,
    longest,
    recover,
    lossStart,
    rebalances,
  }
}
export function samples(sets: Series[], plan: Plan, years: number) {
  const xs = sets[0],
    results: Series = []
  let month = ''
  for (const [i, [d]] of xs.entries()) {
    if (d.slice(0, 7) === month) continue
    month = d.slice(0, 7)
    const target = shift(d, years * 12)
    if (target > last(xs)[0]) break
    const end = floorIndex(xs, target)
    const result = invest(
      sets.map((s) => s.slice(i, end + 1)),
      plan,
      true,
    )
    if (Number.isFinite(result.irr)) results.push([d, result.irr])
  }
  return results
}

// Linear interpolation between adjacent order statistics.
export function quantiles(rows: Series, levels: number[]) {
  const values = rows
    .map((r) => r[1])
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  return levels.map((q) => {
    const i = (values.length - 1) * q,
      lo = Math.floor(i)
    return values[lo] + (values[Math.ceil(i)] - values[lo]) * (i - lo)
  })
}
export function compound(initial: number, monthly: number, years: number, rate: number, target: number) {
  const n = years * 12
  const log = Math.log1p(rate)
  const growth = Math.exp(years * log)
  const factor = rate === 0 ? n : Math.expm1(years * log) / Math.expm1(log / 12)
  return {
    ending: initial * growth + monthly * factor,
    required: Math.max(0, (target - initial * growth) / factor),
    principal: initial + n * monthly,
    initialNeeded: Math.max(0, (target - monthly * factor) / growth),
  }
}
export function fxImpact(asset: number, fx: number) {
  return { combined: (1 + asset) * (1 + fx) - 1, contribution: fx * (1 + asset) }
}
// Each frequency gets the same total cash on the same first common date.
// The invested part follows its own schedule, the cash balance earns zero.
export function equalBudget(sets: Series[], plan: Plan, budget: number, frequency: Plan['frequency']) {
  const schedule = { ...plan, day: 1, frequency, amount: 1 }
  const unit = invest(sets, schedule)
  const amount = budget / unit.buys.length
  return { count: unit.buys.length, ending: unit.ending * amount, amount, paid: budget }
}

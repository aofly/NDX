import { names, keys, convert, cpi, type Key } from './data.ts'
import {
  type Plan,
  type Series,
  align,
  range,
  last,
  invest,
  ratio,
  deflate,
  samples,
  xirr,
  stats,
  days,
  annual,
} from './finance.ts'
import { icon, metrics, section, note, options, table, warn, delta, logo, tabs } from './ui.ts'
import { seriesColor, lines, num, percent, tone } from './chart.ts'
import { spread, yearButtons, state } from './research.ts'
export const plan = {
  amount: 1000,
  fee: 0,
  day: 1,
  frequency: 'month' as Plan['frequency'],
  rebalance: 'none' as Plan['rebalance'],
  currency: 'CNY',
  weights: {} as Partial<Record<Key, number>>,
  real: false,
}
let saved: { rows: string[][] } | undefined
let memo = { signature: '', data: [] as Series }
export function resetPlan(k: Key) {
  plan.weights = { [k]: 100 }
  saved = undefined
}
const p = plan
export function backtest(period: number, dates: string[] | undefined, dividend: boolean) {
  const pick = keys.filter((k) => p.weights[k] != null)
  const sum = pick.reduce((a, k) => a + p.weights[k]!, 0)
  if (pick.includes('CNY')) p.currency = 'CNY'
  const one = p.frequency === 'once'
  const controls = `<form id="invest"><div class="alloc">${keys.map((k) => `<div class="${pick.includes(k) ? 'enabled' : ''}"><button type="button" aria-pressed="${pick.includes(k)}" data-hold="${k}">${logo(k)}${names[k]}</button>${pick.includes(k) ? `<label><input aria-label="${names[k]}占比" type="number" min="0.01" max="100" step=".01" name="w_${k}" value="${p.weights[k]}" required>%</label>` : ''}</div>`).join('')}</div><div class="formgrid">
 <label>投入币种<select name="currency">${options(pick.includes('CNY') ? { CNY: '人民币 CNY' } : { CNY: '人民币 CNY', USD: '美元 USD' }, p.currency)}</select></label>
 <label>投资频率<select name="frequency">${options({ month: '每月定投', week: '每周定投', quarter: '每季定投', once: '一次性投资' }, p.frequency)}</select></label>
 <label>${one ? '初始本金' : '每次投入'}<input name="amount" type="number" min="1" max="100000000" step=".01" required value="${p.amount}"></label>
 <label>买入日<select name="day" ${one || p.frequency === 'week' ? 'disabled' : ''}>${options(Object.fromEntries(Array.from({ length: 28 }, (_, i) => [i + 1, i + 1 + ' 日'])), p.day)}</select></label>
 <label>交易费率 (%)<input name="fee" type="number" min="0" max="5" step=".001" required value="${p.fee}"></label>
 <label>组合再平衡<select name="rebalance">${options({ none: '不再平衡', year: '每年初', quarter: '每季初' }, p.rebalance)}</select></label>
 <button class="primary">${icon('Calculator')}计算回测</button></div></form>`
  const form = section(
    '投资计划',
    controls +
      note(
        '点击资产添加或移除，默认等权，可直接调整比例。权重合计 ' +
          num(sum) +
          '%。' +
          (one
            ? '首个共同报价日投入全部本金。'
            : '每周从首日开始，每月或每季在周期内达到指定日的首个共同报价日买入。') +
          ' 非交易日顺延。' +
          (pick.includes('CNY') ? '汇率资产表示以人民币购入美元并持有，不计息。' : ''),
      ),
    tabs('real', { nominal: '名义金额', real: '实际购买力' }, p.real ? 'real' : 'nominal'),
  )
  if (Math.abs(sum - 100) > 0.001 || pick.some((k) => !(p.weights[k]! > 0)))
    return form + warn('请将持仓权重调整至合计 100%。')
  if (!(p.amount >= 1 && p.amount <= 1e8 && p.fee >= 0 && p.fee <= 5))
    return form + warn('请检查金额和费率。')
  const cfg: Plan = { ...p, fee: p.fee / 100, weights: pick.map((k) => p.weights[k]! / 100) }
  const aligned = align(pick.map((k) => convert(k, p.currency, dividend)))
  const inflation = cpi[p.currency]
  const all = aligned.map((xs) =>
    p.real ? xs.filter(([d]) => d >= inflation[0][0] && d.slice(0, 7) <= last(inflation)[0].slice(0, 7)) : xs,
  )
  const xs = all.map((r) => range(r, period, dates))
  if (xs[0].length < 2) return form + warn('该区间没有足够的共同报价或 CPI 数据，请扩大日期区间。')
  const result = invest(xs, cfg)
  if (!result.buys.length || result.value.length < 2)
    return form + warn('未产生有效持有期，请扩大日期区间或提前买入日。')
  const start = result.buys[0][0],
    end = last(xs[0])[0]
  const sets = xs.map((r) => r.slice(r.length - result.value.length))
  const single = invest(sets, { ...cfg, frequency: 'once', amount: result.paid })
  const money = (v: number) => (p.currency === 'CNY' ? '¥' : '$') + num(v, 0)
  const idle: Series = result.value.map(([d, v], i) => [d, v + result.paid - result.cost[i][1]])
  const real = (r: Series) => (p.real ? deflate(r, inflation) : r)
  const adjusted = real(result.value),
    singleValue = real(single.value)
  const realBuys = real(result.buys)
  const realPaid = realBuys.reduce((a, b) => a + b[1], 0)
  const ending = last(adjusted)[1],
    gain = ending - realPaid
  let paid = 0,
    idx = 0
  const costs: Series = result.value.map(([d]) => {
    if (realBuys[idx]?.[0] === d) paid += realBuys[idx++][1]
    return [d, paid]
  })
  const irr = p.real ? xirr(realBuys, last(adjusted)) : result.irr
  const title =
    pick.map((k) => names[k] + ' ' + p.weights[k] + '%').join(' / ') +
    ' · ' +
    { once: '一次性', month: '每月', quarter: '每季', week: '每周' }[p.frequency] +
    ' ' +
    money(p.amount) +
    ' · 费率 ' +
    p.fee +
    '% · ' +
    { year: '年度再平衡', quarter: '季度再平衡', none: '不再平衡' }[p.rebalance] +
    ' · ' +
    start +
    ' 至 ' +
    end +
    ' · ' +
    (dividend ? '股票全收益' : '价格收益') +
    (p.real ? ' · 实际' : ' · 名义')
  const report = [
    title,
    money(realPaid),
    money(ending),
    money(gain),
    delta(ratio(realPaid, ending)),
    delta(irr),
  ]
  const previous = saved
  const group = section(
    '投资结果',
    metrics([
      ['累计投入本金', money(realPaid)],
      ['期末资产', money(ending)],
      ['累计收益', money(gain), tone(gain)],
      ['投资收益率', percent(ratio(realPaid, ending)), tone(gain)],
      ['资金年化 XIRR', percent(irr), tone(irr)],
    ]) +
      lines([
        { label: '账户价值', xs: adjusted },
        { label: '累计本金', xs: costs, color: seriesColor(1) },
      ]) +
      note(
        title +
          '。投入 ' +
          result.buys.length +
          ' 次，再平衡 ' +
          result.rebalances +
          ' 次，名义交易费用 ' +
          money(result.fees) +
          '。' +
          (p.real
            ? '各笔现金流按当月 CPI 折算为首次投入月购买力。CPI 截至 ' + last(inflation)[0].slice(0, 7) + '。'
            : '') +
          ' XIRR 按实际现金流日期、365 天年化；资产 CAGR 衡量一次买入并持有。',
      ),
    '<button class="link" data-do="savePlan">' + icon('Layers', 15) + '保留方案对比</button>',
  )
  currentReport = report
  const comparison = previous
    ? section(
        '方案对比',
        table(
          ['计划与实际区间', '本金', '期末', '收益', '收益率', 'XIRR'],
          [...previous.rows, report],
          'reports',
        ),
        '<button class="link" data-do="clearPlan">清空</button>',
      )
    : ''
  const risk = section(
    '投资过程风险 · 名义金额',
    metrics([
      ['最大账面亏损', money(result.minLoss), tone(result.minLoss)],
      ['最大亏损率', percent(result.minRate), tone(result.minRate)],
      ['现金流调整回撤', percent(result.dd), 'down'],
      ['最长亏损期', result.longest + ' 天'],
      ['该段回本日', result.recover || (result.lossStart ? '尚未回本' : '无亏损')],
    ]) +
      note(
        '账面亏损以当日市值减累计本金计算。最长亏损期从 ' +
          (result.lossStart || '未曾亏损') +
          ' 起算。回撤对外部入金进行单位净值调整，避免把新增本金算成收益。交易费用包括买入费用和按换仓买卖金额收取的再平衡费用，未扣最终赎回费与税。',
      ),
  )
  const comparable = (xs: Series) => (days(start, end) >= 365 ? annual([start, result.paid], last(xs)) : NaN)
  const diff = last(singleValue)[1] - ending
  const fair = one
    ? ''
    : section(
        '同本金对比 · 一次投入与定投',
        metrics([
          ['一次性期末', money(last(singleValue)[1])],
          ['定投期末', money(ending)],
          ['一次性减定投', money(diff), tone(diff)],
          ['定投含闲置资金年化', percent(comparable(real(idle)))],
          ['一次性资产年化', percent(comparable(singleValue))],
        ]) +
          lines([
            { label: '一次投入', xs: singleValue },
            { label: '定投含闲置现金', xs: real(idle) },
          ]) +
          note(
            '假设在首次买入日已持有全部预算 ' +
              money(result.paid) +
              '。定投待投入资金按零息现金计入总资产；两者使用相同区间、目标配比和费率。基金分红仅在全收益口径下再投入。',
          ),
      )
  const signature = JSON.stringify([pick, cfg, dividend, state.years, p.real])
  if (signature !== memo.signature) memo = { signature, data: samples(all, cfg, state.years) }
  return (
    form +
    group +
    comparison +
    risk +
    fair +
    section(
      '不同投资起点 · 名义 XIRR',
      yearButtons() +
        spread(
          memo.data,
          '按全部可用共同历史逐月移动起点，持有 ' + state.years + ' 年，名义等额投入，日期为起点',
        ),
    ) +
    section(
      '底层资产收益',
      table(
        ['资产', '持有收益', '资产 CAGR', '最大回撤', '年化波动率'],
        sets.map((r, i) => {
          const m = stats(r)
          return [names[pick[i]], delta(m.total), delta(m.cagr), delta(m.dd), percent(m.vol)]
        }),
      ) +
        note(
          '底层资产按投入币种计价，未扣费用，区间以共同交易日为准。汇率使用同日或此前最近报价，截止到最后汇率日。不模拟发布滞后。',
        ),
    )
  )
}
let currentReport: string[] = []
export function savePlan(clear: boolean) {
  saved = clear ? undefined : { rows: [...(saved?.rows || []), currentReport].slice(-4) }
}

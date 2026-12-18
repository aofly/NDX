import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  invest,
  samples,
  deflate,
  distribution,
  correlation,
  simulate,
  align,
  ratio,
} from '../src/finance.ts'
import research from '../data/research.json' with { type: 'json' }
import members from '../data/members.json' with { type: 'json' }
import latest from '../data/latest.json' with { type: 'json' }
import snapshot from '../data/prices.json' with { type: 'json' }
const close = (v, expected) => assert.ok(Math.abs(v - expected) < 1e-8, v + ' != ' + expected)
const cfg = { amount: 100, day: 1, fee: 0, frequency: 'month', rebalance: 'none', weights: [1] }
test('等额月投与原版份额、日期和 XIRR 口径一致', () => {
  const xs = snapshot.prices.NDX.slice(-1250)
  const old = simulate(xs, 1500, 12, 0.001)
  const plan = invest([xs], { ...cfg, amount: 1500, day: 12, fee: 0.001 })
  assert.deepEqual(plan.buys, old.buys)
  close(plan.ending, old.value.at(-1)[1])
  close(plan.irr, old.irr)
  close(plan.fees, old.paid * 0.001)
})
test('外部投入不掩盖单位净值回撤，投入日按收盘买入', () => {
  const a = [
    ['2023-01-02', 10],
    ['2023-02-01', 5],
    ['2023-03-01', 10],
  ]
  const b = invest([a], cfg)
  assert.equal(b.ending, 400)
  close(b.dd, -0.5)
  close(b.minRate, -0.25)
  assert.equal(b.longest, 28)
  assert.equal(b.recover, '2023-03-01')
  assert.deepEqual(
    b.nav,
    a.map(([d, v]) => [d, v / 10]),
  )
})
test('买入与双边再平衡手续费逐笔扣除', () => {
  const dates = ['2023-12-28', '2024-01-02', '2024-01-03']
  const a = dates.map((d, i) => [d, i ? 2 : 1]),
    b = dates.map((d) => [d, 1])
  const q = invest([a, b], { ...cfg, weights: [0.5, 0.5], frequency: 'once', fee: 0.01, rebalance: 'year' })
  close(q.fees, 1 + 0.495)
  close(q.ending, 148.5 - 0.495)
  assert.equal(q.rebalances, 1)
  close(q.dd, -0.01)
})
test('周投、季投与到期不足的样本', () => {
  const xs = ['2024-01-02', '2024-01-09', '2024-01-10', '2024-01-17', '2024-01-22', '2024-01-24'].map((d) => [
    d,
    100,
  ])
  assert.equal(invest([xs], { ...cfg, frequency: 'week' }).paid, 400)
  assert.equal(invest([xs], { ...cfg, frequency: 'quarter' }).paid, 100)
  assert.equal(samples([xs], cfg, 1).length, 0)
})
test('购买力以起始月为基期，超出 CPI 覆盖区间截断', () => {
  const r = deflate(
    [
      ['2024-01-10', 100],
      ['2024-02-02', 110],
      ['2024-03-01', 100],
    ],
    [
      ['2024-01-01', 100],
      ['2024-02-01', 110],
    ],
  )
  assert.equal(r.length, 2)
  close(r[1][1], 100)
})
test('共同报价日、相关系数、样本分布', () => {
  const xs = snapshot.prices.NDX.slice(-100)
  const [a, b] = align([xs, xs.slice(2)])
  close(correlation(a, b), 1)
  const dist = distribution([
    ['a', 0.01],
    ['b', 0.02],
    ['c', 0.03],
    ['d', -0.02],
  ])
  close(dist.positive, 0.75)
  close(dist.median, 0.015)
})
test('双体系完整，六份样本无重复，显示的公开权重不被重新归一', () => {
  const prices = { ...snapshot.prices, ...research.prices }
  assert.equal(Object.keys(latest).length, 9)
  for (const [k, xs] of Object.entries(prices)) {
    const [stamp, p, q] = latest[k]
    assert.ok(Number.isFinite(Date.parse(stamp)) && p > 0 && q > 0 && Math.abs(ratio(q, p)) < 0.3)
    for (const [d, v] of xs) assert.ok(v > 0 && new Date(d).getUTCDay() % 6 !== 0)
  }
  for (const [k, n] of Object.entries({
    NDX: 100,
    SPX: 500,
    CSI300: 300,
    A500: 500,
    CSI500: 500,
    STAR: 50,
  })) {
    const block = members[k],
      rows = block.members
    assert.ok(rows.length >= n && rows.length <= n + 10)
    assert.equal(new Set(rows.map((r) => r[0])).size, rows.length)
    const sum = rows.reduce((a, r) => a + (r[3] || 0), 0)
    assert.ok(sum > 75 && sum < 102)
    assert.ok(rows.every((r) => r[4] > 0 && r[6] > 0 && Number.isFinite(r[5])))
    if (k in research.prices) {
      assert.deepEqual(
        research.prices[k].map((r) => r[0]),
        research.total[k].map((r) => r[0]),
      )
      assert.ok(research.pe[k].every((r) => r[1] > 0))
    }
  }
})
test('核对归档起点、全收益及月报滚动市盈率', () => {
  assert.equal(new Map(research.prices.A500).get('2024-08-30'), 3851.87)
  assert.equal(new Map(research.prices.A500).get('2024-09-02'), 3780.45)
  assert.equal(research.total.NDX[0][0], '1999-03-04')
  assert.equal(research.total.SPX[0][0], '1988-01-04')
  for (const [k, pe] of Object.entries({ CSI300: 13.37, A500: 14.62, CSI500: 22, STAR: 64.37 }))
    assert.equal(new Map(research.pe[k]).get('2026-11-30'), pe)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { accept, parseIndices, parseMetal, parseFx } from '../src/feed.ts'
import {
  compound,
  fxImpact,
  quantiles,
  invest,
  equalBudget,
  xirr,
  distribution,
  calendar,
  correlation,
} from '../src/finance.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b)
const t = '2026-12-18T23:00:00Z'
const now = Date.parse(t)
const line = (code, time, change = 2) => {
  const cells = Array(33).fill('')
  Object.assign(cells, { 2: code.slice(2), 3: 102, 4: 100, 30: time, 32: change })
  return 'v_' + code + '="' + cells.join('~') + '";'
}
test('指数按代码与本地市场时钟校验，单项异常不污染其他资产', () => {
  const a = line('us.NDX', '2026-12-18 16:30:00'),
    b = line('sh000300', '20261218141559'),
    fake = line('us.INX', '2026-12-18 16:00:00', -3)
  const q = parseIndices(b + fake + a, t)
  assert.equal(q.NDX.kind, '收盘参考')
  assert.equal(q.CSI300.kind, '延迟参考')
  assert.equal(q.SPX, undefined)
  assert.ok(accept(q.NDX, ['2026-12-17', 100], now))
  assert.equal(parseIndices(a + a, t).NDX, undefined)
  assert.equal(parseIndices(a.replace('16:30', '23:30'), t).NDX, undefined)
  for (const value of [0, -1, NaN, Infinity, 180])
    assert.ok(!accept({ ...q.NDX, value }, ['2026-12-17', 100], now))
  assert.ok(!accept(q.NDX, ['2026-12-19', 100], now))
  assert.ok(!accept(q.NDX, ['2026-12-17', 100], now + 10 * 86400000))
})
test('金银与汇率拒绝错误币种、错误方向、未来记录和日期回退', () => {
  const gold = { symbol: 'XAU', price: 3000, currency: 'USD', updatedAt: t }
  assert.equal(parseMetal(gold, 'XAU', t).base, undefined)
  for (const patch of [
    { currency: 'CNY' },
    { symbol: 'XAG' },
    { price: -1 },
    { updatedAt: '2026-12-20T00:00:00Z' },
  ])
    assert.throws(() => parseMetal({ ...gold, ...patch }, 'XAU', t))
  const r = { date: '2026-12-17', base: 'USD', quote: 'CNY', rate: 7 }
  const next = { ...r, date: '2026-12-18', rate: 7.01 }
  assert.equal(parseFx([r, next], t).base, 7)
  for (const bad of [[], [next, r], [r, r], [r, { ...next, base: 'EUR' }], [r, { ...next, rate: 0 }]])
    assert.throws(() => parseFx(bad, t))
})
const xs = [
  ['2024-01-05', 100],
  ['2024-01-08', 120],
  ['2024-01-12', 90],
  ['2024-02-01', 110],
]
const cfg = { amount: 100, fee: 0.01, day: 1, weights: [1], frequency: 'day', rebalance: 'none' }
test('每日定投只在有效报价日买入，按同一预算比较频率', () => {
  const sim = invest([xs], cfg)
  assert.equal(sim.buys.length, 4)
  assert.equal(sim.fees, 4)
  near(
    sim.ending,
    xs.reduce((a, [, p]) => a + (99 / p) * 110, 0),
  )
  for (const [frequency, count] of [
    ['day', 4],
    ['week', 3],
    ['month', 2],
    ['quarter', 1],
    ['once', 1],
  ]) {
    const r = equalBudget([xs], cfg, 9876, frequency)
    near(r.amount * r.count, 9876)
    assert.equal(r.count, count)
    near(r.ending, invest([xs], { ...cfg, frequency, amount: r.amount }).ending)
  }
})
test('复利正算、反推和负收益情景，汇率贡献包含交叉项', () => {
  for (const rate of [0, 1e-10, 0.05, -0.08]) {
    const r = compound(10000, 1000, 20, rate, 0)
    const inv = compound(10000, 1000, 20, rate, r.ending)
    near(inv.required, 1000)
    near(inv.initialNeeded, 10000)
  }
  near(compound(10000, 1000, 20, 0, 0).ending, 250000)
  near(compound(100, 0, 2, 0.1, 0).ending, 121)
  near(fxImpact(0.1, -0.05).combined, 0.045)
  near(fxImpact(0.1, -0.05).contribution, -0.055)
})
test('无根 XIRR、零波动相关性、持平窗口与缺报月份', () => {
  assert.ok(
    Number.isNaN(
      xirr(
        [
          ['2020-01-01', 10],
          ['2021-01-01', 10],
        ],
        ['2021-01-01', 9],
      ),
    ),
  )
  assert.ok(
    Number.isNaN(
      correlation(
        xs,
        xs.map(([d]) => [d, 1]),
      ),
    ),
  )
  const r = [
    ['a', 0],
    ['b', -0.1],
    ['c', 0.2],
    ['d', 0.1],
  ]
  near(distribution(r).negative, 0.25)
  near(quantiles(r, [0.5])[0], 0.05)
  assert.deepEqual(
    calendar(
      [
        ['2025-09-01', 1],
        ['2025-11-03', 2],
        ['2025-12-02', 4],
      ],
      7,
    ),
    { '2025-12': 1 },
  )
})

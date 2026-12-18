import assert from 'node:assert/strict'
import test from 'node:test'
import snapshot from '../data/prices.json' with { type: 'json' }
import {
  align,
  annual,
  calendar,
  declines,
  inCny,
  moving,
  range,
  rolling,
  shift,
  simulate,
  stats,
  xirr,
} from '../src/finance.ts'
const { prices } = snapshot
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`)

test('四份快照都按日期严格递增，报价为有限正数', () => {
  assert.deepEqual(Object.keys(prices), ['NDX', 'SPX', 'GOLD', 'CNY'])
  for (const xs of Object.values(prices)) {
    assert.ok(xs.length > 10000)
    xs.forEach(([d, p], i) => {
      assert.equal(new Date(d).toISOString().slice(0, 10), d)
      assert.ok(p > 0 && Number.isFinite(p))
      if (i) assert.ok(xs[i - 1][0] < d)
    })
  }
})
test('已知历史节点、账面跌幅与修复日期', () => {
  const ndx = new Map(prices.NDX)
  assert.equal(ndx.get('2024-12-31'), 21012.17)
  assert.equal(ndx.has('2019-04-19'), false)
  assert.equal(new Map(prices.SPX).get('2024-12-31'), 5881.63)
  const e = declines(prices.NDX.filter(([d]) => d < '2025')).episodes[0]
  assert.deepEqual(e, {
    start: '2000-03-27',
    bottom: '2002-10-07',
    end: '2015-11-03',
    depth: 804.64 / 4704.73 - 1,
  })
  near(calendar(prices.NDX, 4)['2022'], -0.3297, 0.00005)
  near(calendar(prices.SPX, 4)['2022'], -0.1944, 0.00005)
})
test('月收益复合等于年收益，不将残缺首年当全年', () => {
  for (const xs of Object.values(prices)) {
    const m = calendar(xs, 7),
      y = calendar(xs, 4)
    assert.equal(y[xs[0][0].slice(0, 4)], undefined)
    for (const [year, v] of Object.entries(y)) {
      const comp = Object.entries(m)
        .filter(([k]) => k.startsWith(year))
        .reduce((s, [, p]) => s * (1 + p), 1)
      near(v, comp - 1)
    }
  }
})
test('回撤按峰值分段，未修复事件不填结束日', () => {
  const d = declines([
    ['a', 10],
    ['b', 7],
    ['c', 9],
    ['d', 10],
    ['e', 6],
  ])
  assert.equal(d.episodes.length, 2)
  near(d.worst, -0.4)
  assert.equal(d.episodes[0].end, undefined)
  assert.equal(d.episodes[1].end, 'd')
})
test('月末与闰日向前对齐、滚动年化不偷看周末之后报价', () => {
  assert.equal(shift('2024-02-29', -12), '2023-02-28')
  assert.equal(shift('2024-03-31', -1), '2024-02-29')
  const xs = [
    ['2022-12-30', 10],
    ['2023-01-03', 11],
    ['2024-01-01', 12],
  ]
  assert.deepEqual(range(xs, 12), xs)
  assert.deepEqual(range(xs, 0, ['2022-12-31', '2024-01-01']), xs.slice(1))
  near(rolling(xs, 1)[0][1], annual(xs[0], xs[2]))
  assert.deepEqual(moving(xs, 2), [
    ['2023-01-03', 10.5],
    ['2024-01-01', 11.5],
  ])
  assert.ok(Number.isNaN(stats(xs.slice(0, 2)).cagr))
})
test('对比取共同日期，人民币估值不使用未来报价', () => {
  const a = [
    ['2024-01-01', 10],
    ['2024-01-02', 11],
    ['2024-01-03', 12],
    ['2024-01-04', 13],
  ]
  const b = [
    ['2024-01-01', 6],
    ['2024-01-03', 7],
  ]
  assert.deepEqual(align([a, b]), [[a[0], a[2]], b])
  assert.deepEqual(inCny(a, b), [
    ['2024-01-01', 60],
    ['2024-01-02', 66],
    ['2024-01-03', 84],
  ])
})
test('定投日顺延、手续费和现金流年化', () => {
  const xs = [
    ['2023-01-02', 100],
    ['2023-01-04', 110],
    ['2023-02-02', 200],
  ]
  const r = simulate(xs, 100, 2, 0.01)
  assert.equal(r.paid, 200)
  near(r.value.at(-1)[1], 297)
  assert.equal(simulate(xs, 100, 3, 0).paid, 100)
  assert.equal(simulate(xs, 100, 20, 0).paid, 0)
  near(xirr([['2023-01-01', 100]], ['2024-01-01', 110]), 0.1)
  near(
    xirr(
      [
        ['2023-01-01', 100],
        ['2024-01-01', 100],
      ],
      ['2024-01-01', 150],
    ),
    -0.5,
  )
})

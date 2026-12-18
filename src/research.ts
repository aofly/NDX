import {
  assets,
  keys,
  names,
  equities,
  members,
  prices,
  pe,
  shiller,
  type Key,
  type Member,
  events,
  convert,
} from './data.ts'
import {
  css,
  esc,
  lines,
  num,
  percent,
  plot,
  histogram,
  tooltip,
  seriesColor,
  returnScale,
  tone,
} from './chart.ts'
import {
  align,
  range,
  ratio,
  days,
  annual,
  declines,
  rolling,
  distribution,
  last,
  stats,
  correlation,
  type Series,
  shift,
  floorIndex,
} from './finance.ts'
import { table, section, options, tabs, metrics, note, warn, delta, selector, logo } from './ui.ts'

export const state = {
  other: 'SPX' as Key,
  sort: 'weight',
  query: '',
  industry: '',
  years: 5,
  metric: 'cagr',
  basis: 'local',
  compare: ['NDX', 'SPX', 'GOLD'] as Key[],
  pair: 'compare',
  view: 'weight',
}
const s = state
const cap = (v: number) => (v >= 10000 ? num(v / 10000) + ' 万亿' : num(v, 0) + ' 亿')
export function intro(k: Key) {
  const a = assets[k],
    cn = equities.includes(k),
    xs = prices[k]
  return section(
    '认识' + a[0],
    `<div class="learn">${[
      [cn ? '编制与历史' : '概念与历史', (cn ? '发布于 ' + a[4] + '。' : '') + a[5]],
      ['收益与风险', a[6]],
      ['投资方式', a[7]],
    ]
      .map(([label, text]) => '<div><b>' + label + '</b><p>' + text + '</p></div>')
      .join('')}</div>` +
      (xs[0][0] < a[4] ? note('发布前的历史为前身或回溯序列，不能代表当时可投资的产品收益。') : ''),
    '<small>历史起点 ' + xs[0][0] + '</small>',
  )
}
const contribution = (r: Member) => (r[3] == null ? NaN : (r[3] * r[5]) / 100)
const weight = (r: Member) => r[3] ?? 0
const company = (code: string) =>
  (({ GOOGL: 'GOOG', FOXA: 'FOX', NWSA: 'NWS' }) as Record<string, string>)[code] || code
export function memberRows(k: Key) {
  const rows = members[k]!.members.filter(
    (r) =>
      (!s.industry || s.industry === r[2]) &&
      (r[0] + r[1] + r[2]).toLowerCase().includes(s.query.trim().toLowerCase()),
  )
  const value = (r: Member) =>
    s.sort === 'cap'
      ? r[6]
      : s.sort === 'rise'
        ? r[5]
        : s.sort === 'fall'
          ? -r[5]
          : s.sort === 'plus'
            ? contribution(r)
            : s.sort === 'minus'
              ? -contribution(r)
              : weight(r)
  rows.sort(
    (a, b) =>
      (Number.isNaN(value(b)) ? -Infinity : value(b)) - (Number.isNaN(value(a)) ? -Infinity : value(a)),
  )
  const us = k === 'NDX' || k === 'SPX'
  return (
    '<small>共 ' +
    rows.length +
    ' 只 · ' +
    (us ? '美元' : '人民币') +
    '</small>' +
    table(
      ['证券', '代码', '行业', '总市值', '流通市值', '权重', '价格', '涨跌幅', '估算贡献 (百分点)'],
      rows.map((r) => [
        esc(r[1]),
        esc(r[0]),
        esc(r[2]),
        cap(r[6]),
        r[7] ? cap(r[7]) : '—',
        r[3] === null ? '—' : num(r[3], 3) + '%',
        num(r[4]),
        delta(r[5] / 100),
        '<span class="' + tone(contribution(r)) + '">' + num(contribution(r), 4) + '</span>',
      ]),
      'members',
    )
  )
}
export function composition(k: Key) {
  const block = members[k]
  if (!block)
    return (
      intro(k) +
      section(
        '长期表现',
        metrics(
          [1, 3, 5, 10, 15, 20].map((y) => {
            const xs = range(prices[k], y * 12)
            const r = days(xs[0][0], last(xs)[0]) >= y * 365 - 5 ? stats(xs).cagr : NaN
            return [y + ' 年年化', percent(r), tone(r)]
          }),
        ),
      ) +
      note('该资产没有股票成分。可在资产对比中研究与其他资产的相关性及金银比。')
    )
  const us = !!block.nasdaqDate
  const rows = block.members.slice().sort((a, b) => weight(b) - weight(a))
  const companies = Array.from(new Map(rows.map((r) => [company(r[0]), r])).values())
  const sectors = new Map<string, number>()
  rows.forEach((r) => sectors.set(r[2], (sectors.get(r[2]) || 0) + weight(r)))
  const weights = rows.filter((r) => r[3] !== null)
  const sum = (xs: Member[]) => xs.reduce((a, r) => a + weight(r), 0)
  const sectorRows = [...sectors].sort((a, b) => b[1] - a[1])
  const dailyColor = returnScale('day')
  const tm = plot(
    () => ({
      tooltip: { ...tooltip(), formatter: (p: any) => esc(p.data?.labelText || p.name) },
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          visibleMin: 1,
          itemStyle: { gapWidth: 2, borderWidth: 0, borderColor: css('panel') },
          label: {
            show: true,
            color: css('text'),
            overflow: 'truncate',
            padding: 2,
            // Fixed-width rich text tokens disappear as a unit if a tile cannot fit them.
            rich: {
              ticker: { width: 42, fontWeight: 650 },
              name: { width: 72, fontWeight: 650 },
              move: { width: 56, fontWeight: 500 },
            },
            formatter: (p: any) =>
              `{${us && p.name.length <= 4 ? 'ticker' : 'name'}|${p.name}}\n{move|${percent(p.data.change / 100)}}`,
            lineHeight: 17,
          },
          data: (s.view === 'weight' ? weights : rows).map((r) => ({
            name: us ? r[0] : r[1],
            value: s.view === 'weight' ? weight(r) : r[6],
            change: r[5],
            labelText:
              r[1] +
              ' · ' +
              r[2] +
              ' · ' +
              percent(r[5] / 100) +
              ' · 权重 ' +
              (r[3] === null ? '—' : num(r[3], 3) + '%'),
            itemStyle: {
              color: dailyColor(r[5] / 100),
            },
          })),
        },
      ],
    }),
    'plot tree',
  )
  const sector = plot(
    () => ({
      tooltip: { ...tooltip(), valueFormatter: (v: number) => num(v, 2) + '%' },
      grid: { left: 68, right: 55, top: 7, bottom: 7 },
      xAxis: { type: 'value', show: false },
      yAxis: {
        type: 'category',
        data: sectorRows.map((x) => x[0]),
        inverse: true,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: css('text'), fontSize: 12 },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 13,
          data: sectorRows.map((x, i) => ({
            value: x[1],
            itemStyle: { color: seriesColor(i), borderRadius: 3 },
          })),
          label: {
            show: true,
            position: 'right',
            color: css('muted'),
            fontSize: 12,
            formatter: (p: any) => num(p.value, 1) + '%',
          },
        },
      ],
    }),
    'plot tree',
  )
  const other = s.other === k ? (k === 'SPX' ? 'NDX' : 'SPX') : s.other
  const lookup = new Map(members[other]!.members.map((r) => [r[0], r]))
  const intersection = rows.filter((r) => lookup.has(r[0]))
  const overlap = intersection.reduce((a, r) => a + Math.min(weight(r), weight(lookup.get(r[0])!)), 0)
  const archive = block.published
    ? '<details class="panel"><summary>完整月末权重表 · ' +
      block.weightDate +
      ' · ' +
      block.published.length +
      ' 只</summary>' +
      note('这是基准日的全部证券与权重。调样后与当前名单不完全一致，不将已调出证券的权重转给新成员。') +
      table(
        ['证券', '代码', '基准日权重'],
        block.published
          .slice()
          .sort((a, b) => b[2] - a[2])
          .map(([code, label, w]) => [esc(label), esc(code), num(w, 3) + '%']),
      ) +
      '</details>'
    : ''
  const controls = `<div class="controls"><input type="search" name="query" placeholder="名称 / 代码 / 行业" value="${esc(s.query)}"><select aria-label="行业" name="industry">${options(Object.fromEntries([['', '全部行业'], ...sectorRows.map(([name]) => [name, name])]), s.industry)}</select><select aria-label="排序" name="sort">${options({ weight: '权重优先', cap: '市值优先', rise: '涨幅排行', fall: '跌幅排行', plus: '正贡献排行', minus: '负贡献排行' }, s.sort)}</select></div>`
  return (
    intro(k) +
    section(
      '指数构成',
      metrics([
        ['成分证券', rows.length + ' 只'],
        ['公司数量', companies.length + ' 家'],
        ['行业数量', sectors.size + ' 个'],
        ['总市值', cap(companies.reduce((a, r) => a + r[6], 0))],
        ['流通市值', us ? '未披露' : cap(rows.reduce((a, r) => a + r[7]!, 0))],
        ['前十权重', num(sum(rows.slice(0, 10))) + '%'],
      ]) +
        note(
          `${
            us
              ? '美元 · 美股名单与行情按采集日期展示，供应商未标明成交时点。发行人总市值对多股类去重。'
              : '人民币 · 沪深行情 ' +
                rows
                  .map((r) => r[8])
                  .sort()
                  .at(-1) +
                '，流通市值不等于自由流通市值。'
          } 权重${us ? '采集' : '基准'}日 ${block.weightDate}，匹配 ${weights.length}/${rows.length} 只，合计 ${num(sum(rows))}%。调样缺值不重新归一；贡献为对应权重 × 当日涨跌幅，仅作估算。`,
        ),
      '<small>' + (us ? '采集' : '名单') + ' ' + block.date + '</small>',
    ) +
    '<div class="split">' +
    section('成分股热力图', tm, tabs('view', { weight: '按权重', cap: '按市值' }, s.view)) +
    section('行业权重', sector, '<small>按已披露权重汇总</small>') +
    '</div>' +
    section(
      '成分股重合度',
      metrics([
        ['重合证券', intersection.length + ' 只'],
        ['占本指数样本', num((intersection.length / rows.length) * 100) + '%'],
        ['已知重合权重', num(overlap) + '%'],
        [
          '共同持仓示例',
          intersection
            .slice(0, 3)
            .map((r) => esc(us ? r[0] : r[1]))
            .join(' · ') || '—',
        ],
      ]) + note('按证券代码匹配，重合权重为共同证券两边已知权重较小值之和。不同上市地或股类视为不同证券。'),
      selector(
        other,
        equities.filter((x) => x !== k),
        'other',
      ),
    ) +
    section('全部成分股', '<div id="constituents">' + memberRows(k) + '</div>', controls) +
    archive
  )
}
export function drawdowns(xs: Series) {
  const { curve, episodes, worst } = declines(xs)
  return (
    section(
      '历史回撤',
      metrics([
        ['最大回撤', percent(worst), 'down'],
        ['当前回撤', percent(last(curve)[1]), tone(last(curve)[1])],
        ['回到前高需上涨', percent(1 / (1 + last(curve)[1]) - 1)],
        ['超 20% 回撤', episodes.filter((e) => e.depth <= -0.2).length + ' 次'],
      ]) +
        lines([{ label: '距前高', xs: curve, color: css('down') }], { pct: true, zero: true }) +
        note('回撤从所选区间内的前高计算。亏损 50% 后要上涨 100% 才能回本，回本时间从前高开始按自然日计算。'),
    ) +
    section(
      '最深的回撤周期',
      table(
        ['前高日', '谷底日', '最大跌幅', '下跌天数', '修复日期', '谷底至修复', '回本总天数'],
        episodes
          .slice(0, 15)
          .map((e) => [
            e.start,
            e.bottom,
            delta(e.depth),
            '' + days(e.start, e.bottom),
            e.end || '尚未修复',
            e.end ? days(e.bottom, e.end) + ' 天' : '—',
            (e.end ? '' : '已 ') + days(e.start, e.end || last(xs)[0]) + ' 天',
          ]),
      ),
    ) +
    section(
      '市场事件回看',
      table(
        ['事件', '事件日', '后 1 月', '后 1 年', '后 3 年'],
        events
          .filter(([d]) => d >= xs[0][0] && d <= last(xs)[0])
          .reverse()
          .map(([d, n]) => [
            n,
            d,
            ...[1, 12, 36].map((m) =>
              shift(d, m) > last(xs)[0]
                ? '—'
                : delta(ratio(xs[floorIndex(xs, d)][1], xs[floorIndex(xs, shift(d, m))][1])),
            ),
          ]),
      ) + note('以事件日或之前最近收盘价为起点，展示随后累计收益。日期仅为历史参照，不代表因果关系。'),
    )
  )
}
export const yearButtons = () =>
  tabs(
    'years',
    { '1': '1 年', '3': '3 年', '5': '5 年', '10': '10 年', '15': '15 年', '20': '20 年' },
    s.years,
  )
export function spread(rows: Series, title: string) {
  const dist = distribution(rows)
  if (!dist) return warn('完整持有期样本不足，请缩短年限或扩大日期区间。')
  return (
    metrics([
      ['历史盈利比例', num(dist.positive * 100) + '%'],
      ['中位数', percent(dist.median), tone(dist.median)],
      ['最优 · ' + dist.best[0], percent(dist.best[1]), tone(dist.best[1])],
      ['最差 · ' + dist.worst[0], percent(dist.worst[1]), tone(dist.worst[1])],
      ['样本数量', num(rows.length, 0)],
    ]) +
    histogram(rows.map((r) => r[1])) +
    note(title + '。横轴为收益区间，纵轴为样本数。历史窗口存在重叠，盈利比例不代表未来概率。')
  )
}
function compounding(xs: Series, end: string) {
  const i = floorIndex(xs, end)
  const horizons = [1, 3, 5, 10, 15, 20, 30].flatMap((y) => {
    const j = floorIndex(xs, shift(end, -12 * y))
    if (j < 0) return []
    const a = xs[j],
      b = xs[i],
      change = ratio(a[1], b[1])
    return [[y + ' 年', a[0], delta(change), delta(annual(a, b)), num(10000 * (1 + change))]]
  })
  if (!horizons.length) return ''
  return section(
    '持有期与复利',
    table(['持有年限', '起始报价日', '累计收益', '复合年化', '每万本金期末价值'], horizons) +
      note(
        '以 ' + end + ' 为统一终点，按各年限向前取最近报价。期末价值使用实际历史表现，不按固定回报率外推。',
      ),
  )
}
export function rollingView(xs: Series, subset: Series) {
  const rows = rolling(xs, s.years).filter(([d]) => d >= subset[0][0] && d <= last(subset)[0])
  if (s.metric === 'sum')
    for (const r of rows) {
      r[1] = ratio(xs[floorIndex(xs, shift(r[0], -12 * s.years))][1], xs[floorIndex(xs, r[0])][1])
    }
  return (
    compounding(xs, last(subset)[0]) +
    section(
      '滚动收益分布',
      yearButtons() +
        spread(rows, '筛选区间对应窗口结束日，每个报价日向前回看 ' + s.years + ' 年，日期为窗口终点'),
      tabs('metric', { cagr: '复合年化', sum: '累计收益' }, s.metric),
    ) +
    (rows.length
      ? section('滚动收益走势', lines([{ label: s.years + ' 年持有收益', xs: rows }], { pct: true }))
      : '')
  )
}
export function valuation(k: Key) {
  const block = members[k]
  const sh = shiller.filter((r) => r[3] && r[2]),
    cur = last(sh),
    prev = sh.at(-13)!
  if (k === 'SPX') {
    const series: Series = shiller.map((r) => [r[0], r[4]])
    return (
      section(
        '标普500 · 周期调整市盈率',
        valueStats(series, 'CAPE') +
          lines([{ label: 'CAPE', xs: series }]) +
          note('Shiller CAPE 用实际价格除以过去十年平均实际盈利。与下方普通市盈率的平滑期不同。'),
      ) +
      section(
        '盈利与股息 · ' + cur[0].slice(0, 7),
        metrics([
          ['普通市盈率', num(cur[1] / cur[3]!) + ' 倍'],
          ['股息率', num((cur[2]! / cur[1]) * 100) + '%'],
          ['每股盈利', num(cur[3]!) + ' 美元'],
          ['盈利同比', delta(ratio(prev[3]!, cur[3]!))],
        ]) +
          lines([
            { label: '盈利', xs: sh.map((r) => [r[0], r[3]!]) },
            { label: '股息', xs: sh.map((r) => [r[0], r[2]!]) },
          ]) +
          note(
            '使用 Shiller 月度序列的近 12 个月盈利与股息，部分为插值。只展示已披露月份，指数月均价格不同于月末收盘。',
          ),
      )
    )
  }
  if (!block?.valuation)
    return section(
      '估值口径',
      note(
        k === 'NDX'
          ? '暂无经核验且口径一致的纳斯达克100历史估值序列。可切换标普500或 A 股指数查看估值。'
          : '该资产没有可用于计算市盈率、市净率和股息率的企业财务报表。',
      ),
    )
  const rows = block.valuation,
    history = pe[k]
  const price = new Map(prices[k])
  const profit: Series = history.filter(([d]) => price.has(d)).map(([d, v]) => [d, price.get(d)! / v])
  const end = last(profit),
    prior = profit[floorIndex(profit, shift(end[0], -12))]
  return (
    section(
      '指数估值 · ' + last(rows)[0],
      valueStats(history, '滚动市盈率') +
        metrics([
          ['市净率 · ' + block.pb![0], num(block.pb![1]) + ' 倍'],
          ['股息率', num(last(rows)[2]) + '%'],
          ['总股本市盈率', num(last(rows)[1]) + ' 倍'],
          ['隐含盈利同比', prior ? delta(ratio(prior[1], end[1])) : '—'],
        ]) +
        lines([{ label: '滚动市盈率', xs: history }]) +
        note(
          '滚动市盈率来自中证指数历史行情，分位为样本中不高于当前估值的比例。股息率与总股本市盈率取自日度估值表，市净率来自月报。',
        ),
    ) +
    section(
      '隐含盈利趋势',
      lines([{ label: '指数点位 ÷ 滚动市盈率', xs: profit }]) +
        note(
          '指数点位除以滚动市盈率，用于观察盈利变化。样本调整和除数变化也会影响该值，不能当作成分企业财报利润合计。',
        ),
    )
  )
}
function valueStats(xs: Series, label: string) {
  const value = last(xs)[1]
  return metrics([
    [label, num(value) + ' 倍'],
    ['样本分位', num((100 * xs.filter((r) => r[1] <= value).length) / xs.length, 1) + '%'],
    ['首个样本', xs[0][0]],
    ['样本数', num(xs.length, 0)],
  ])
}
export function comparison(period: number, custom: string[] | undefined, dividend: boolean) {
  if (s.pair === 'metals') {
    const [a, b] = align([prices.GOLD, prices.SILVER])
    const xs = range(
      a.map(([d, p], i) => [d, p / b[i][1]]),
      period,
      custom,
    )
    if (!xs.length) return warn('请调整日期，金银比自 2006 年 12 月开始。')
    return section(
      '金银比',
      metrics([
        ['最新比值', num(last(xs)[1])],
        ['最高', num(stats(xs).high)],
        ['最低', num(stats(xs).low)],
        ['区间中位', num(distribution(xs)!.median)],
      ]) +
        lines([{ label: '金银比', xs }], { main: true }) +
        note('一金衡盎司黄金对应的白银金衡盎司数。只取共同报价日，伦敦金午后价和现货银收盘价并非同一时点。'),
    )
  }
  const pick = s.compare
  const all = align(pick.map((k) => convert(k, s.basis, dividend)))
  const xs = all.map((r) => range(r, period, custom))
  const control =
    '<div class="choices">' +
    keys
      .map(
        (k) =>
          `<button class="${pick.includes(k) ? 'active' : ''}" data-compare="${k}">${logo(k)}${names[k]}</button>`,
      )
      .join('') +
    '</div>'
  if (xs[0].length < 3) return control + warn('共同报价不足，请调整资产或日期。')
  const curves = xs.map((r, i) => ({
    label: names[pick[i]],
    color: css('series-' + keys.indexOf(pick[i])),
    xs: r.map(([d, p]): [string, number] => [d, ratio(r[0][1], p)]),
  }))
  return (
    section(
      '多资产累计收益',
      control +
        lines(curves, { pct: true }) +
        note(
          '只用共同报价日 · ' +
            xs[0][0][0] +
            ' 至 ' +
            last(xs[0])[0] +
            '。' + (s.basis === 'CNY' ? '境外资产按美联储 H.10 汇率折算为人民币。' : '各资产使用原计价币种。') + '非同步收市会影响相关性。',
        ),
    ) +
    section(
      '收益与风险',
      table(
        ['资产', '区间收益', '复合年化', '最大回撤', '年化波动'],
        xs.map((r, i) => {
          const m = stats(r)
          return [names[pick[i]], delta(m.total), delta(m.cagr), delta(m.dd), num(m.vol * 100) + '%']
        }),
      ),
    ) +
    section(
      '日收益相关性',
      table(
        ['资产', ...pick.map((k) => names[k])],
        xs.map((r, i) => [
          names[pick[i]],
          ...xs.map((y) => {
            const v = correlation(r, y)
            return (
              '<span class="cor" style="background:color-mix(in srgb,' +
              (v < 0 ? 'var(--series-1)' : 'var(--series-0)') +
              ' ' +
              Math.round(38 * Math.abs(v)) +
              '%,transparent)">' +
              num(v) +
              '</span>'
            )
          }),
        ]),
      ) + note('用相邻共同报价日的简单收益计算 Pearson 相关系数。越接近 1 越同向，负值表示倾向反向变化。'),
    )
  )
}

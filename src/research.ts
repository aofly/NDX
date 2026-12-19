import {
  currency,
  cpi,
  fxBasis,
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
  quantiles,
  fxImpact,
  deflate,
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
import { coverage, table, section, options, tabs, metrics, note, warn, delta, selector, logo } from './ui.ts'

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
  valuation: 'main',
  view: 'weight',
  sector: 'weight',
  curve: 'cumulative',
  order: 'total' as 'total' | 'cagr' | 'dd' | 'vol',
  highlight: '',
  crisis: '2020-03-11',
}
const s = state
const cap = (v: number, us: boolean) =>
  (v >= 10000 ? num(v / 10000) + ' 万亿' : num(v, v < 100 ? 2 : 0) + ' 亿') + (us ? '美元' : '元人民币')
const chineseNames: Record<string, string> = {
  AAPL: '苹果',
  MSFT: '微软',
  NVDA: '英伟达',
  AMZN: '亚马逊',
  TSLA: '特斯拉',
  AMD: '超威半导体',
  INTC: '英特尔',
  QCOM: '高通',
  CSCO: '思科',
  COST: '好市多',
  WMT: '沃尔玛',
  IBM: '国际商业机器',
  KO: '可口可乐',
  PEP: '百事',
  JPM: '摩根大通',
  DIS: '迪士尼',
  NKE: '耐克',
  SBUX: '星巴克',
  MCD: '麦当劳',
}
const display = (r: Member) => esc((chineseNames[r[0]] ? chineseNames[r[0]] + ' · ' : '') + r[1])
const weightLabel = (r: Member) => (r[3] === null ? '—' : num(r[3], 3) + '%')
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
      (r[0] + r[1] + r[2] + (chineseNames[r[0]] || '')).toLowerCase().includes(s.query.trim().toLowerCase()),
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
  const us = currency(k) === 'USD'
  if (!rows.length) return warn('没有匹配的成分证券，请尝试其他关键词或行业。')
  return (
    '<small>共 ' +
    rows.length +
    ' 只 · ' +
    (us ? '美元' : '人民币') +
    '</small>' +
    table(
      [
        '证券',
        '代码',
        '行业',
        '总市值',
        '流通市值',
        '权重',
        us ? '价格 (美元)' : '价格 (元)',
        '涨跌幅',
        '估算贡献 (百分点)',
        us ? '采集日' : '报价日',
      ],
      rows.map((r) => [
        display(r),
        esc(r[0]),
        esc(r[2]),
        cap(r[6], us),
        r[7] ? cap(r[7], us) : '—',
        weightLabel(r),
        num(r[4]),
        delta(r[5] / 100),
        '<span class="' + tone(contribution(r)) + '">' + num(contribution(r), 4) + '</span>',
        esc(r[8]),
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
  const us = currency(k) === 'USD'
  const rows = block.members.slice().sort((a, b) => weight(b) - weight(a))
  const issuers = new Map<string, Member>()
  for (const row of rows) if (!issuers.has(company(row[0]))) issuers.set(company(row[0]), row)
  const companies = Array.from(issuers.values())
  const sectors = new Map<string, number>()
  const byCap = s.sector === 'cap',
    count = s.sector === 'count'
  const formatSector = (v: number) => (count ? num(v, 0) + ' 只' : byCap ? cap(v, us) : num(v, 1) + '%')
  for (const r of byCap ? companies : rows) {
    if (!count && !byCap && r[3] === null) continue
    sectors.set(r[2], (sectors.get(r[2]) || 0) + (byCap ? r[6] : count ? 1 : weight(r)))
  }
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
          data: (s.view === 'weight' ? weights : companies).map((r) => ({
            name: us ? r[0] : r[1],
            value: s.view === 'weight' ? weight(r) : r[6],
            change: r[5],
            labelText:
              (chineseNames[r[0]] || r[1]) +
              ' · ' +
              cap(r[6], us) +
              ' · ' +
              r[2] +
              ' · ' +
              percent(r[5] / 100) +
              ' · 权重 ' +
              weightLabel(r),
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
      tooltip: { ...tooltip(), valueFormatter: formatSector },
      grid: { left: 68, right: byCap ? 130 : 65, top: 7, bottom: 7 },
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
            formatter: (p: any) => formatSector(p.value),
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
  const controls = `<div class="controls"><input type="search" name="query" placeholder="名称 / 代码 / 行业" value="${esc(s.query)}"><select aria-label="行业" name="industry">${options(
    Object.fromEntries([
      ['', '全部行业'],
      ...Array.from(new Set(rows.map((r) => r[2])))
        .sort()
        .map((name) => [name, name]),
    ]),
    s.industry,
  )}</select><select aria-label="排序" name="sort">${options({ weight: '权重优先', cap: '市值优先', rise: '涨幅排行', fall: '跌幅排行', plus: '正贡献排行', minus: '负贡献排行' }, s.sort)}</select></div>`
  return (
    intro(k) +
    section(
      '指数构成',
      metrics([
        ['成分证券', rows.length + ' 只'],
        ['公司数量', companies.length + ' 家'],
        ['行业数量', new Set(rows.map((r) => r[2]).filter((x) => x !== '未分类')).size + ' 个'],
        [
          '总市值',
          cap(
            companies.reduce((a, r) => a + r[6], 0),
            us,
          ),
        ],
        [
          '流通市值',
          rows.some((r) => r[7] == null)
            ? '未披露'
            : cap(
                rows.reduce((a, r) => a + r[7]!, 0),
                us,
              ),
        ],
        ['前十权重', num(sum(rows.slice(0, 10))) + '%'],
      ]) +
        note(
          `${
            us
              ? '美元 · 美股名单与行情按采集日期展示，供应商未标明成交时点。总市值按发行人去重，取权重最高股类的公司市值近似，市值图与行业统计同步去重。'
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
    section('行业分布', sector, tabs('sector', { weight: '权重', cap: '市值', count: '证券数' }, s.sector)) +
    '</div>' +
    section(
      '成分股重合度',
      metrics([
        ['重合证券', intersection.length + ' 只'],
        ['占本指数样本', num((intersection.length / rows.length) * 100) + '%'],
        [
          '已知重合权重',
          intersection.length && !intersection.some((r) => r[3] != null && lookup.get(r[0])![3] != null)
            ? '—'
            : num(overlap) + '%',
        ],
        [
          '共同持仓示例',
          intersection
            .slice(0, 3)
            .map((r) => esc(us ? r[0] : r[1]))
            .join(' · ') || '—',
        ],
      ]) +
        note('按证券代码匹配，重合权重为共同证券两边已知权重较小值之和。不同上市地或股类视为不同证券。') +
        (intersection.length
          ? '<details><summary>查看全部共同证券 · ' +
            intersection.length +
            ' 只</summary>' +
            table(
              ['证券', '代码', names[k], names[other]],
              intersection.map((r) => [
                display(r),
                esc(r[0]),
                weightLabel(r),
                weightLabel(lookup.get(r[0])!),
              ]),
            ) +
            '</details>'
          : ''),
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
        note(
          '点击记录的前高日可定位图表，重新选择时间范围可还原。回撤从所选区间内的前高计算。亏损 50% 后要上涨 100% 才能回本，回本时间从前高开始按自然日计算。',
        ),
    ) +
    section(
      '最深的回撤周期',
      table(
        ['前高日', '谷底日', '最大跌幅', '下跌天数', '修复日期', '谷底至修复', '回本总天数'],
        episodes
          .slice(0, 15)
          .map((e) => [
            `<button class="link" data-zoom="${e.start},${e.end || last(xs)[0]}">${e.start} ↗</button>`,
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
    { '1': '1 年', '3': '3 年', '5': '5 年', '10': '10 年', '15': '15 年', '20': '20 年', '30': '30 年' },
    s.years,
  )
export function spread(rows: Series, title: string, history?: Series) {
  const dist = distribution(rows)
  if (!dist) return warn('完整持有期样本不足，请缩短年限或扩大日期区间。')
  const [p10, p25, p75, p90] = quantiles(rows, [0.1, 0.25, 0.75, 0.9])
  const window = (d: string) =>
    history ? history[floorIndex(history, shift(d, -12 * s.years))][0] + ' 至 ' + d : d
  return (
    metrics([
      ['历史盈利比例', num(dist.positive * 100) + '%'],
      ['历史亏损比例', num(dist.negative * 100) + '%'],
      ['中位数', percent(dist.median), tone(dist.median)],
      ['最优 · ' + window(dist.best[0]), percent(dist.best[1]), tone(dist.best[1])],
      ['最差 · ' + window(dist.worst[0]), percent(dist.worst[1]), tone(dist.worst[1])],
      ['样本数量', num(rows.length, 0)],
    ]) +
    '<small>P10　' +
    percent(p10) +
    '　 P25　' +
    percent(p25) +
    '　 P75　' +
    percent(p75) +
    '　 P90　' +
    percent(p90) +
    '</small>' +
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
      '<small>持有期限 · 上方日期仅筛选窗口结束日</small>' +
        yearButtons() +
        spread(rows, '筛选区间对应窗口结束日，每个报价日向前回看 ' + s.years + ' 年，日期为窗口终点', xs),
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
    prev = sh.find((r) => r[0] === shift(cur[0], -12))
  const valuationTabs = tabs(
    'valuation',
    {
      main: k === 'SPX' ? 'CAPE' : '滚动市盈率',
      pe: k === 'SPX' ? '普通市盈率' : '总股本市盈率',
      yield: '股息率',
    },
    s.valuation,
  )
  const isYield = s.valuation === 'yield'
  if (k === 'SPX') {
    const series: Series = isYield
      ? sh.map((r) => [r[0], r[2]! / r[1]])
      : s.valuation === 'pe'
        ? sh.filter((r) => r[3]! > 0).map((r) => [r[0], r[1] / r[3]!])
        : shiller.map((r) => [r[0], r[4]])
    const label = isYield ? '股息率' : s.valuation === 'pe' ? '普通市盈率' : 'CAPE'
    return (
      section(
        '标普500 · 估值历史',
        valueChart(series, label) +
          note(
            'Shiller CAPE 用实际价格除以过去十年平均实际盈利。普通市盈率与股息率按当月均价和近 12 个月盈利或股息计算。',
          ),
        valuationTabs,
      ) +
      section(
        '盈利与股息 · ' + cur[0].slice(0, 7),
        metrics([
          ['普通市盈率', num(cur[1] / cur[3]!) + ' 倍'],
          ['股息率', num((cur[2]! / cur[1]) * 100) + '%'],
          ['每股盈利', num(cur[3]!) + ' 美元'],
          ['盈利同比', prev ? delta(ratio(prev[3]!, cur[3]!)) : '—'],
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
  const values: Series = isYield
    ? rows.map(([d, , dy]) => [d, dy / 100])
    : s.valuation === 'pe'
      ? rows.map(([d, v]) => [d, v])
      : history
  const label = isYield ? '股息率' : s.valuation === 'pe' ? '总股本市盈率' : '滚动市盈率'
  const price = new Map(prices[k])
  const profit: Series = history.filter(([d]) => price.has(d)).map(([d, v]) => [d, price.get(d)! / v])
  const end = last(profit),
    prior = profit[floorIndex(profit, shift(end[0], -12))]
  return (
    section(
      '指数估值 · ' + names[k],
      valueChart(values, label) +
        metrics([
          ['市净率 · ' + block.pb![0], num(block.pb![1]) + ' 倍'],
          ['股息率 · ' + last(rows)[0], num(last(rows)[2]) + '%'],
          ['总股本市盈率 · ' + last(rows)[0], num(last(rows)[1]) + ' 倍'],
          ['隐含盈利同比', prior ? delta(ratio(prior[1], end[1])) : '—'],
        ]) +
        note(
          '滚动市盈率来自中证指数历史行情，分位为样本中不高于当前估值的比例。股息率与总股本市盈率取自日度估值表，市净率来自月报。',
        ),
      valuationTabs,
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
function valueChart(xs: Series, label: string) {
  const levels = quantiles(xs, [0.25, 0.5, 0.75])
  const value = last(xs)[1],
    pct = label === '股息率'
  const format = (x: number) => (pct ? num(x * 100) + '%' : num(x) + ' 倍')
  return (
    metrics([
      [label, format(value)],
      ['样本分位', num((100 * xs.filter((r) => r[1] <= value).length) / xs.length, 1) + '%'],
      ['历史中位数', format(levels[1])],
      ['最新样本', last(xs)[0]],
      ['首个样本', xs[0][0]],
      ['样本数', num(xs.length, 0)],
    ]) +
    lines([{ label, xs }], { levels, pct }) +
    '<small>分位参考线　P25 ' +
    format(levels[0]) +
    '　中位数 ' +
    format(levels[1]) +
    '　P75 ' +
    format(levels[2]) +
    '</small><details><summary>估值分布</summary>' +
    histogram(
      xs.map((r) => r[1]),
      !pct,
      true,
    ) +
    '</details>'
  )
}
export function comparison(period: number, custom: string[] | undefined, dividend: boolean, real: boolean) {
  if (s.pair === 'metals') {
    const [a, b] = align([prices.GOLD, prices.SILVER])
    const xs = range(
      a.map(([d, p], i) => [d, p / b[i][1]]),
      period,
      custom,
    )
    if (xs.length < 2) return warn('请调整日期，金银比自 2006 年 12 月开始。')
    return section(
      '金银比',
      metrics([
        ['最新比值', num(last(xs)[1])],
        ['最高', num(stats(xs).high)],
        ['最低', num(stats(xs).low)],
        ['区间均值', num(xs.reduce((a, b) => a + b[1], 0) / xs.length)],
        ['样本分位', num((100 * xs.filter((x) => x[1] <= last(xs)[1]).length) / xs.length) + '%'],
        ['区间中位', num(distribution(xs)!.median)],
      ]) +
        lines([{ label: '金银比', xs }]) +
        `<small data-interval="${xs[0][0]},${last(xs)[0]}">` +
        coverage(xs, period, custom) +
        '</small>' +
        note('一金衡盎司黄金对应的白银金衡盎司数。只取共同报价日，伦敦金午后价和现货银收盘价并非同一时点。'),
    )
  }
  const pick = s.compare
  const all = align(
    pick.map((k) => {
      const r = convert(k, s.basis, dividend)
      return real ? deflate(r, cpi[s.basis === 'CNY' ? 'CNY' : currency(k)]) : r
    }),
  )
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
  const norm = s.curve === 'norm',
    draw = s.curve === 'draw'
  const curves = xs.map((r, i) => ({
    label: names[pick[i]],
    color: css('series-' + keys.indexOf(pick[i])),
    xs: draw
      ? declines(r).curve
      : r.map(([d, p]): [string, number] => [d, norm ? (100 * p) / r[0][1] : ratio(r[0][1], p)]),
  }))
  return (
    section(
      norm ? '归一化走势' : draw ? '多资产回撤' : '多资产累计收益',
      control +
        `<span hidden data-interval="${xs[0][0][0]},${last(xs[0])[0]}"></span>` +
        lines(curves, { pct: !norm, highlight: s.highlight }) +
        note(
          '共同报价日 · ' +
            coverage(xs[0], period, custom) +
            '。' +
            (s.basis === 'CNY' ? fxBasis : '各资产使用原计价币种') +
            '。' +
            (real ? '按各计价币种 CPI 折算，剔除缺报月份。' : '') +
            '非同步收市会影响相关性。' +
            (norm ? '以首日 100 为基准。' : ''),
        ),
      tabs('curve', { cumulative: '累计收益', norm: '归一化', draw: '回撤' }, s.curve),
    ) +
    section(
      '收益与风险',
      table(
        ['资产', '区间收益', '复合年化', '最大回撤', '年化波动'],
        xs
          .map((r, i) => ({ k: pick[i], m: stats(r) }))
          .sort((a, b) => b.m[s.order] - a.m[s.order])
          .map(({ k, m }) => [
            `<button data-highlight="${k}" class="${s.highlight === names[k] ? 'link' : ''}">${logo(k)}${names[k]}</button>`,
            delta(m.total),
            delta(m.cagr),
            delta(m.dd),
            percent(m.vol),
          ]),
      ),
      tabs('order', { total: '收益 ↓', cagr: '年化 ↓', dd: '回撤 ↓', vol: '波动 ↓' }, s.order),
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
      ) +
        note(
          '用相邻共同报价日的简单收益计算 Pearson 相关系数。越接近 1 越同向，负值表示倾向反向变化。蓝色为正，橙色为负，零附近接近无色。',
        ),
    ) +
    exchange(pick, xs[0], dividend) +
    crisis(pick, xs)
  )
}

function exchange(pick: Key[], dates: Series, dividend: boolean) {
  const usd = pick.filter((k) => currency(k) === 'USD')
  if (!usd.length) return ''
  const first = dates[0][0],
    end = last(dates)[0]
  const rates = prices.CNY
  const a = rates[floorIndex(rates, first)],
    b = rates[floorIndex(rates, end)]
  if (!a || !b || end > last(rates)[0] || days(a[0], first) > 8 || days(b[0], end) > 8)
    return note('汇率无法覆盖共同区间的端点。选择人民币计价可对齐可用日期。')
  const fx = ratio(a[1], b[1])
  return section(
    '汇率影响 · 名义收益',
    table(
      ['美元资产', '资产自身', '美元兑人民币', '汇率贡献（百分点）', '人民币收益'],
      usd.map((k) => {
        const raw = new Map(convert(k, 'local', dividend))
        const asset = ratio(raw.get(first)!, raw.get(end)!)
        const { combined, contribution } = fxImpact(asset, fx)
        return [names[k], delta(asset), delta(fx), num(contribution * 100), delta(combined)]
      }),
    ) +
      note(
        '汇率贡献含交叉项，等于（1 + 资产收益率）× 汇率涨跌。汇率观测 ' +
          a[0] +
          ' 至 ' +
          b[0] +
          '。' +
          fxBasis +
          '。',
      ),
  )
}
function crisis(pick: Key[], xs: Series[]) {
  const cal = xs[0],
    end = last(cal)[0]
  const available = events.filter(([d]) => d >= cal[0][0] && d < end).reverse()
  if (!available.length) return note('当前共同区间未覆盖预设历史事件，可扩大时间范围。')
  const date = available.find(([d]) => d === s.crisis)?.[0] || available[0][0]
  const start = floorIndex(cal, date),
    stop = floorIndex(cal, shift(date, 12))
  const rows = xs.map((r, i) => {
    const sample = r.slice(start, stop + 1)
    if (sample.length < 2) return [names[pick[i]], '—', '—', '—', '—']
    const worst = declines(sample).episodes[0]
    const peak = worst && r[floorIndex(r, worst.start)][1]
    const recovery = worst && r.slice(floorIndex(r, worst.bottom) + 1).find((x) => x[1] >= peak)
    return [
      names[pick[i]],
      delta(stats(sample).total),
      delta(worst?.depth ?? 0),
      worst?.bottom || '—',
      recovery ? days(worst.bottom, recovery[0]) + ' 天 · ' + recovery[0] : worst ? '截至区间末未修复' : '—',
    ]
  })
  return section(
    '历史事件对比',
    table(['资产', '区间收益', '最大回撤', '谷底日', '谷底至修复'], rows) +
      note(
        '从事件日或此前最近共同报价起观察一年，实际 ' +
          cal[start][0] +
          ' 至 ' +
          cal[stop][0] +
          (end < shift(date, 12) ? '（未满一年）' : '') +
          '。修复追踪至 ' +
          end +
          '，以重回该段前高为准。事件仅供定位，不能据此推断因果。',
      ),
    '<select name="crisis" aria-label="历史事件">' +
      options(Object.fromEntries(available.map(([d, n]) => [d, d + ' · ' + n])), date) +
      '</select>',
  )
}

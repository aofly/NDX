import {
  assets,
  keys,
  members,
  cpi,
  pe,
  prices,
  shiller,
  total,
  collected,
  ecb,
  h10,
  fxBasis,
  type Key,
} from './data.ts'
import { days, last } from './finance.ts'
import { table } from './ui.ts'
import { store, loading, quote, historyKind } from './quotes.ts'

const csi = 'https://www.csindex.com.cn/'
const fred = 'https://fred.stlouisfed.org/series/'
const h10Url = 'https://www.federalreserve.gov/releases/h10/hist/dat00_ch.htm'
const dataSources: Record<Key, [string, string]> = {
  NDX: ['FRED / Nasdaq', fred + 'NASDAQ100'],
  SPX: ['FRED / S&P DJI', fred + 'SP500'],
  CSI300: ['中证指数', csi],
  A500: ['中证指数', csi],
  CSI500: ['中证指数', csi],
  STAR: ['中证指数', csi],
  GOLD: ['世界黄金协会 / 伦敦 PM', 'https://www.gold.org/goldhub/data/gold-prices'],
  SILVER: ['新浪财经 / 伦敦现货银', 'https://finance.sina.com.cn/futures/quotes/XAG.shtml'],
  CNY: ['美联储 H.10 / 纽约午间', h10Url],
}
const link = (url: string, text: string) => `<a target="_blank" rel="noopener" href="${url}">${text} ↗</a>`
const clock = (date?: string) =>
  date ? new Date(date).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '未记录'
const tail = (rows: [string, ...unknown[]][]) => last(rows)[0]
type Row = [string, string, string, string, number, string?]
function group(title: string, rows: Row[]) {
  const stale = rows.filter((r) => days(r[2], new Date().toISOString().slice(0, 10)) > r[4])
  return `<details><summary>${title}<small>${rows.length} 项 · ${stale.length ? stale.length + ' 项观测较早' : '查看日期'}</small></summary>${table(
    ['数据', '观测或基准日', '来源与计划', '最近更新批次采集时间'],
    rows.map((r) => [
      r[0],
      r[2] + (stale.includes(r) ? '<small class="lag">观测较早</small>' : ''),
      r[1] + '<small>' + r[3] + '</small>',
      clock(r[5]),
    ]),
    'data-status',
  )}</details>`
}
export function marketStatus(cny: boolean) {
  const records = keys.map((k) => {
    const r = store[k],
      q = quote(k, cny)
    const source = q.source + (q.fx ? ' × ECB ' + q.fx.day : '')
    return [
      assets[k][0],
      q.observed + '<small>' + q.kind + '</small>',
      source + '<small>' + (q.state || q.baseline) + '</small>',
      clock(r.quote?.collected) + (r.error ? '<small>尝试 ' + clock(r.attempt) + '</small>' : ''),
    ]
  })
  const count = keys.filter((k) => store[k].quote && !store[k].error).length
  const issues = keys
    .filter((k) => store[k].error)
    .map((k) => assets[k][0])
    .join('、')
  return `<div class="heading"><h2>市场行情</h2><button class="link" data-do="refresh" ${loading ? 'disabled' : ''}>${loading ? '查询中…' : '重新获取'}</button></div>
 <div class="quote-summary"><strong>${loading ? '正在获取' : '已获取 ' + count + ' / 9'}</strong><span>打开或刷新时查询 · 可能延迟</span></div>
 ${!loading && issues ? '<p class="lag">' + issues + ' 未取得有效新报价，查看明细了解留用数据。</p>' : ''}
 <details ${document.querySelector('#live-status details[open]') ? 'open' : ''}><summary>逐项行情与基准<small>查看获取时间</small></summary><p>指数使用市场当地时间。金银时间为接口更新时间，涨跌相对最近历史基准或日线。汇率为工作日参考值。</p>${table(['资产', '来源时间', '来源与状态', '最近成功获取 · 北京'], records, 'data-status')}</details>`
}
export function statusCenter(cny: boolean) {
  const history: Row[] = [],
    constituents: Row[] = [],
    values: Row[] = [],
    macro: Row[] = []
  for (const k of keys) {
    const [name, url] = dataSources[k],
      title = assets[k][0],
      day = tail(prices[k]),
      cn = assets[k][2] === '中国'
    history.push([
      title,
      link(url, name),
      k === 'CNY' ? h10 : day,
      k === 'CNY' ? '周更' : historyKind(k, day) + ' · 交易日',
      k === 'CNY' ? 12 : cn ? 8 : 5,
      collected['prices.' + k],
    ])
    const b = members[k]
    if (!b) continue
    const src = cn ? link(csi, '中证指数') : link('https://stockanalysis.com/', 'Stock Analysis')
    history.push([
      title + '全收益',
      cn
        ? src
        : k === 'NDX'
          ? link(fred + 'NASDAQXNDX', 'Nasdaq / FRED')
          : link('https://finance.yahoo.com/quote/%5ESP500TR/', 'Yahoo / S&P DJI'),
      tail(total[k]!),
      '交易日',
      cn ? 8 : 5,
      collected['total.' + k],
    ])
    constituents.push(
      [
        title + '名单',
        src + (cn ? ' · 腾讯行情' : ' · Nasdaq'),
        b.date,
        '每周检查',
        12,
        b.collected?.members,
      ],
      [
        title + '权重',
        src,
        b.weightDate,
        cn ? '月末基准 · 每周检查' : '每周采集',
        cn ? 50 : 12,
        b.collected?.[cn ? 'published' : 'members'],
      ],
    )
    if (pe[k]?.length)
      values.push([title + '滚动市盈率', src, tail(pe[k]), '交易日', 8, collected['pe.' + k]])
    if (b.pb) values.push([title + '市净率', src, b.pb[0], '月度', 50, b.collected?.pb])
    if (b.valuation)
      values.push([
        title + '股息率与总股本市盈率',
        src,
        tail(b.valuation),
        '交易日',
        8,
        b.collected?.valuation,
      ])
  }
  history.push([
    '美元兑人民币补充',
    link('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml', '欧洲央行'),
    tail(ecb.rates),
    '工作日',
    5,
    ecb.collected,
  ])
  const sh = link('https://datahub.io/core/s-and-p-500', 'Shiller / DataHub')
  values.push(
    ['标普 CAPE', sh, tail(shiller), '月度', 90, collected['shiller.shiller']],
    [
      '标普盈利与股息',
      sh,
      tail(shiller.filter((r) => r[2] && r[3])),
      '月度 · 存在滞后',
      160,
      collected['shiller.shiller'],
    ],
  )
  macro.push(
    ['美国 CPI', link(fred + 'CPIAUCNS', 'BLS / FRED'), tail(cpi.USD), '月度', 75, collected['cpi.USD']],
    [
      '中国 CPI',
      link('https://data.bis.org/topics/CPI', 'OECD / BIS'),
      tail(cpi.CNY),
      '月度',
      100,
      collected['cpi.CNY'],
    ],
  )
  return `<div id="live-status">${marketStatus(cny)}</div>
 <p class="status-intro">历史研究仅使用归档值。计划按来源列示，受授权及节假日影响。时间为数据发生变化且校验通过的批次（北京），旧归档缺少独立记录。任务失败和未启用情况见 ${link('https://github.com/aofly/NDX/actions/workflows/refresh.yml', '更新记录')}。</p>
 ${group('历史价格与全收益', history)}${group('指数成分', constituents)}${group('估值与盈利', values)}${group('宏观数据', macro)}
 <details><summary>计算口径与来源差异</summary><p>浏览器直连腾讯行情、Gold API 和 Frankfurter 的 ECB 数据。现货报价不写入日线。黄金取伦敦午后基准，白银取现货日线。每金衡盎司为 31.1034768 克。即期折算使用两项可用参考价，时间可能不同。</p>
 <p>历史汇率取${fxBasis}，欧洲央行每欧元人民币除以每欧元美元，由远观换算。H.10 发布后替换临时尾段，结果可能变化。使用同日或此前 8 天内的最近汇率，止于最后观测。</p>
 <p>NDX 在 1986 年前及 2002-01-29、SPX 早期历史由 Yahoo 补录，中证 A500 两笔由东方财富补录。指数发布前为回溯或前身序列。全收益假设分红再投入。CPI 按月事后折算。中国 CPI 自 2025 年 4 月从 OECD 衔接 BIS 月度变化。</p></details>`
}

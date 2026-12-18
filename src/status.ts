import { assets, keys, members, cpi, pe, prices, shiller, total, type Key } from './data.ts'
import { days, last } from './finance.ts'
import { quoteLink } from './quotes.ts'

const csi = 'https://www.csindex.com.cn/'
const fred = 'https://fred.stlouisfed.org/series/'
const h10 = 'https://www.federalreserve.gov/releases/h10/hist/dat00_ch.htm'
const dataSources: Record<Key, [string, string]> = {
  NDX: ['FRED / Nasdaq', fred + 'NASDAQ100'],
  SPX: ['FRED / S&P DJI', fred + 'SP500'],
  CSI300: ['中证指数', csi],
  A500: ['中证指数', csi],
  CSI500: ['中证指数', csi],
  STAR: ['中证指数', csi],
  GOLD: ['世界黄金协会 / 伦敦 PM', 'https://www.gold.org/goldhub/data/gold-prices'],
  SILVER: ['新浪财经 / 伦敦现货银', 'https://finance.sina.com.cn/futures/quotes/XAG.shtml'],
  CNY: ['美联储 H.10 / 纽约午间', h10],
}
const now = () => new Date().toISOString().slice(0, 10)
const within = (day: string, threshold: number) => days(day, now()) <= threshold
const status = (day: string, threshold: number, label: string) =>
  `<time datetime="${day}">${day}</time><small>${within(day, threshold) ? label : '观测较早'}</small>`
const tail = (rows: Array<[string, ...unknown[]]>) => last(rows)[0]
const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`
export const quoteType = (k: Key) =>
  k === 'GOLD' || k === 'SILVER' ? '现货参考' : k === 'CNY' ? '汇率参考' : '指数参考'

export function historicalStatus(cny: boolean) {
  return keys.map((k) => {
    const day = tail(prices[k])
    const [label, url] = dataSources[k]
    return [
      assets[k][0],
      link(quoteLink(k, cny), k === 'NDX' ? 'Nasdaq' : k === 'SPX' ? 'S&P DJI' : quoteType(k)),
      link(url, label),
      status(day, k === 'CNY' ? 16 : 8, k === 'CNY' ? '纽约午间' : k === 'GOLD' ? '午后基准' : k === 'SILVER' ? '现货日线' : '收盘'),
      k === 'CNY' ? '周度发布' : '交易日日线',
    ]
  })
}

export function researchStatus() {
  const sections: [string, string, string, number, string][] = [
    ['美国 CPI', link(fred + 'CPIAUCNS', '美国劳工统计局 / FRED'), tail(cpi.USD), 75, '月度'],
    ['中国 CPI', link('https://data.bis.org/topics/CPI', 'OECD / BIS 衔接'), tail(cpi.CNY), 100, '月度'],
    ['标普 CAPE', link('https://datahub.io/core/s-and-p-500', 'Shiller / DataHub'), tail(shiller), 105, '月度'],
  ]
  for (const k of keys) {
    const block = members[k]
    if (!block) continue
    const chinese = assets[k][2] === '中国'
    sections.push([
      assets[k][0] + '全收益',
      chinese ? link(csi, '中证指数') : k === 'NDX' ? link(fred + 'NASDAQXNDX', 'FRED / Nasdaq') : link('https://finance.yahoo.com/quote/%5ESP500TR/', 'Yahoo Finance / S&P DJI'),
      tail(total[k]!),
      8,
      '交易日',
    ], [
      assets[k][0] + '权重',
      chinese ? link(csi, '中证指数') : link('https://stockanalysis.com/', 'Stock Analysis'),
      block.weightDate,
      50,
      chinese ? '月末基准' : '每周采集',
    ])
    if (pe[k]?.length) sections.push([assets[k][0] + '滚动市盈率', link(csi, '中证指数'), tail(pe[k]), 16, '交易日'])
  }
  return sections.map(([name, source, day, due, freq]) => [name, source, status(day, due, '已归档'), freq])
}

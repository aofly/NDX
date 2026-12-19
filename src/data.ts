import { type Series, inCny, last, floorIndex, days } from './finance.ts'
export const assets = {
  NDX: [
    '纳斯达克100',
    'NDX',
    '美国',
    '#1d70ce',
    '1985-01-31',
    '纳斯达克上市的大型非金融企业，以修正市值加权。每年重选样本，按季度调整权重，同一公司可有多个股份类别。',
    '数字化、研发与规模效应驱动盈利。行业集中，利率上行或盈利不及预期容易放大波动。',
    '跟踪 NDX 的 ETF、QDII 或联接基金。留意场内溢价和额度限制。',
  ],
  SPX: [
    '标普500',
    'SPX',
    '美国',
    '#de394d',
    '1957-03-04',
    '由指数委员会按需调整样本，每季重设股份与流通因子。从美国大型企业中遴选，考量盈利、流动性和公众持股，按自由流通调整市值加权。更早的记录为前身或回溯数据。',
    '收益取决于美国企业盈利、估值和股息。行业覆盖较广，大市值公司仍可能主导表现。',
    '指数基金、ETF 或 QDII。比较费率、跟踪误差和分红税负。',
  ],
  CSI300: [
    '沪深300',
    '000300',
    '中国',
    '#e9444d',
    '2005-04-08',
    '沪深市场规模较大、流动性较好的 300 只证券，按调整股本加权，每半年定期调样。',
    '大盘企业盈利与股息是长期回报来源。留意金融、消费等行业周期以及权重集中。',
    '沪深300 ETF、ETF 联接或指数基金。',
  ],
  A500: [
    '中证A500',
    '000510',
    '中国',
    '#3968db',
    '2024-09-23',
    '选取各行业代表性较强的 500 只证券，兼顾行业分布与细分行业龙头，设有互联互通和 ESG 等筛选条件，通常半年调样。',
    '覆盖传统与新兴行业。历史回溯期较长，实际发布后样本较短，需防范回溯偏差。',
    '跟踪中证A500的 ETF 或场外指数基金。',
  ],
  CSI500: [
    '中证500',
    '000905',
    '中国',
    '#f08f29',
    '2007-01-15',
    '剔除沪深300样本及大市值证券后，结合流动性和规模选取 500 只证券，按调整股本加权，半年调样。',
    '侧重中盘企业的扩张和盈利改善。流动性、经营周期及融资条件会放大回撤。',
    '跟踪中证500的 ETF 或联接基金，注意增强策略偏离。',
  ],
  STAR: [
    '科创50',
    '000688',
    '中国',
    '#775cdc',
    '2020-07-23',
    '从上海科创板选取市值大、流动性好的 50 只证券，以调整市值加权，设权重上限，每季度调样。',
    '依赖研发成果商业化和产业投资周期。半导体权重较高，估值波动与技术迭代风险突出。',
    '科创50 ETF 或联接基金。关注集中度和跟踪误差。',
  ],
  GOLD: [
    '国际黄金',
    'XAU/USD',
    '贵金属',
    '#c68a17',
    '1970-01-02',
    '美元计价的一金衡盎司黄金。历史使用伦敦午后定盘价，2015 年起采用 LBMA 黄金价格机制。',
    '无内生现金流。实际利率、美元、央行储备与避险需求影响定价，可能经历长期低迷。',
    '实物金、黄金 ETF 或积存金。考虑保管、点差与汇率成本。',
  ],
  SILVER: [
    '国际白银',
    'XAG/USD',
    '贵金属',
    '#8192ac',
    '2006-12-18',
    '美元计价的一金衡盎司伦敦现货银报价。白银从货币金属发展为光伏、电子等产业的重要原料。',
    '供需、工业周期与投资需求共同驱动。价格波动通常大于黄金，不产生利息。',
    '实物银或白银基金。期货型产品还承担展期收益和杠杆风险。',
  ],
  CNY: [
    '美元兑人民币',
    'USD/CNY',
    '外汇',
    '#00977a',
    '1981-01-02',
    '一美元可兑换的人民币元数。历史使用美联储 H.10 纽约午间买入汇率，跨越 1994 年汇率并轨和 2005 年汇改。',
    '上涨代表美元相对人民币升值。这里只计算汇兑变化，不计存款利息，注意在岸与离岸市场差异。',
    '通过合规银行渠道换汇。留意点差、兑换限制与实际成交价格。',
  ],
}
export type Key = keyof typeof assets
export const keys = Object.keys(assets) as Key[]
export const equities = keys.slice(0, 6)
export const names = Object.fromEntries(keys.map((k) => [k, assets[k][0]])) as Record<Key, string>
export const currency = (k: Key) => (assets[k][2] === '中国' || k === 'CNY' ? 'CNY' : 'USD')
export type Member = [string, string, string, number | null, number, number, number, number | null, string]
type Block = {
  collected?: Record<string, string>
  date: string
  weightDate: string
  members: Member[]
  published?: [string, string, number][]
  pb?: [string, number]
  valuation?: [string, number, number][]
  nasdaqDate?: string
}
type Database = {
  pe: Record<Key, Series>
  prices: Record<Key, Series>
  collected: Record<string, string>
  ecb: { rates: Series; collected: string }
  total: Partial<Record<Key, Series>>
  members: Partial<Record<Key, Block>>
  cpi: Record<string, Series>
  shiller: [string, number, number | null, number | null, number][]
}
export const { pe, prices, collected, ecb, total, members, cpi, shiller }: Database = JSON.parse(
  document.querySelector('#data')!.textContent!,
)
export const h10 = document.querySelector<HTMLElement>('#data')!.dataset.h10!
export const fxBasis =
  '美联储 H.10 至 ' + h10 + (last(prices.CNY)[0] > h10 ? '，后续使用欧洲央行参考汇率交叉折算' : '')
export function convert(k: Key, denom: string, dividend: boolean) {
  const xs = (dividend && total[k]) || prices[k]
  if (denom === 'local' || denom === currency(k)) return xs
  if (denom === 'CNY') return inCny(xs, prices.CNY)
  if (k === 'CNY') return []
  const fx = prices.CNY
  return xs.flatMap(([d, p]): Series => {
    const r = fx[floorIndex(fx, d)]
    return r && d <= last(fx)[0] && days(r[0], d) <= 8 ? [[d, p / r[1]]] : []
  })
}
export const events = [
  ['1987-10-19', '黑色星期一'],
  ['1997-07-02', '亚洲金融危机'],
  ['2000-03-10', '互联网泡沫高位'],
  ['2001-09-11', '美国 9·11 事件'],
  ['2005-07-21', '人民币汇率改革'],
  ['2008-09-15', '雷曼兄弟破产'],
  ['2011-08-05', '美国主权评级下调'],
  ['2015-06-12', 'A 股阶段高点'],
  ['2018-03-22', '中美贸易摩擦升级'],
  ['2020-03-11', '新冠全球大流行'],
  ['2022-03-16', '美联储开启加息'],
  ['2024-09-24', '中国金融政策发布会'],
  ['2025-04-02', '美国关税政策公布'],
]

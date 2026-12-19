import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8')
const worker = await build({
  entryPoints: ['src/sample-worker.ts'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  legalComments: 'none',
})
const bundle = await build({
  define: { __SAMPLE_WORKER__: JSON.stringify(worker.outputFiles[0].text) },
  entryPoints: ['src/app.ts'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  legalComments: 'none',
})
const font = readFileSync(
  'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
).toString('base64')
const { version } = JSON.parse(read('package.json'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Invalid release version')
const { prices, updatedAt, h10Through, collected } = JSON.parse(read('data/prices.json'))
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt))) {
  throw new Error('Missing or invalid snapshot time')
}
if (h10Through !== prices.CNY.at(-1)[0]) throw Error('H.10 date mismatch')
const research = JSON.parse(read('data/research.json'))
const members = JSON.parse(read('data/members.json'))
const ecb = JSON.parse(read('data/ecb.json'))
function validateSeries(rows, name) {
  if (
    !rows?.length ||
    rows.some(
      ([day, value], i) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        new Date(day).toISOString().slice(0, 10) !== day ||
        (i && day <= rows[i - 1][0]) ||
        !Number.isFinite(value) ||
        value <= 0,
    )
  )
    throw Error('Invalid series ' + name)
}
// Minimum complete archive at the V2.2 migration boundary, before adding any FX tail.
const floors = {
  prices: {
    NDX: 10384,
    SPX: 24859,
    CNY: 11468,
    GOLD: 14559,
    SILVER: 5187,
    CSI300: 5335,
    A500: 5335,
    CSI500: 5335,
    STAR: 1689,
  },
  total: { NDX: 6992, SPX: 9814, CSI300: 5335, A500: 5335, CSI500: 5335, STAR: 1689 },
  cpi: { USD: 1366, CNY: 406 },
  pe: { CSI300: 3695, A500: 554, CSI500: 3695, STAR: 1568 },
}
for (const [type, limits] of Object.entries(floors)) {
  for (const [key, count] of Object.entries(limits)) {
    const rows = type === 'prices' ? (prices[key] ?? research.prices[key]) : research[type][key]
    validateSeries(rows, key)
    if (rows.length < count) throw Error('Archive truncated: ' + type + '.' + key)
  }
}
validateSeries(ecb.rates, 'ECB')
if (!Number.isFinite(Date.parse(ecb.collected)) || ecb.rates.some(([, v]) => v < 3 || v > 12))
  throw Error('Invalid ECB data')
if (
  research.shiller.length < 1187 ||
  research.shiller.some(
    ([, p, div, eps]) =>
      !Number.isFinite(p) || p <= 0 || [div, eps].some((v) => v != null && !Number.isFinite(v)),
  )
)
  throw Error('Incomplete Shiller data')
validateSeries(
  research.shiller.map(([day, , , , cape]) => [day, cape]),
  'CAPE',
)
const times = { ...collected, ...research.collected }
const extension = ecb.rates.filter(([day]) => day > prices.CNY.at(-1)[0])
if (
  extension.length &&
  (Date.parse(extension[0][0]) - Date.parse(prices.CNY.at(-1)[0]) > 8 * 86400000 ||
    Math.abs(extension[0][1] / prices.CNY.at(-1)[1] - 1) > 0.05)
)
  throw Error('Review H.10 / ECB boundary')
prices.CNY = prices.CNY.concat(extension)
const all = { ...prices, ...research.prices }
for (const [key, n] of Object.entries({
  NDX: 100,
  SPX: 500,
  CSI300: 300,
  A500: 500,
  CSI500: 500,
  STAR: 50,
  GOLD: 0,
  SILVER: 0,
  CNY: 0,
})) {
  if (n && (members[key]?.members.length < n || !members[key] || !research.total[key]))
    throw Error('Incomplete index ' + key)
  if (!all[key]) throw Error('Missing price ' + key)
  if (n && research.pe[key]) {
    const { valuation, pb } = members[key]
    validateSeries(valuation, key + ' valuation')
    if (
      !pb ||
      !Number.isFinite(pb[1]) ||
      pb[1] <= 0 ||
      valuation.some(([, , dy]) => !Number.isFinite(dy) || dy < 0 || dy > 20)
    )
      throw Error('Incomplete valuation ' + key)
  }
}
const mark = read('src/logo.svg')
const logo = 'data:image/svg+xml;base64,' + Buffer.from(mark).toString('base64')
for (const [key, group] of Object.entries(members)) {
  const codes = new Set()
  for (const [code, name, industry, weight, price, change, cap, floatCap, date] of group.members) {
    if (
      !code ||
      codes.has(code) ||
      !name ||
      !industry ||
      !(price > 0 && cap > 0) ||
      !Number.isFinite(change) ||
      (weight !== null && !(weight >= 0 && weight <= 100)) ||
      (floatCap !== null && !(floatCap > 0)) ||
      !Number.isFinite(Date.parse(date))
    )
      throw Error('Invalid constituent ' + key + ' ' + code)
    codes.add(code)
  }
}
const licenses =
  ['lucide', '@fontsource-variable/inter', 'echarts', 'zrender']
    .map((x) => read('node_modules/' + x + '/LICENSE'))
    .join('\n') +
  '\n' +
  read('node_modules/echarts/NOTICE')
mkdirSync('dist', { recursive: true })
const page = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="application-name" content="远观"><meta name="version" content="${version}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="先认知 后投资。研究全球九项资产的历史表现、指数构成、估值与定投。">
<title>远观 · 全球资产认知与长期投资研究</title><link rel="icon" type="image/svg+xml" sizes="any" href="${logo}">
<style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-display:swap}
${read('src/style.css')}</style></head><body>
<template id="brand-mark">${mark}</template>
<header></header><main></main><footer></footer><dialog aria-labelledby="dialog-title"></dialog>
<noscript>请启用 JavaScript 以查看行情并计算投资指标。</noscript>
<script type="application/json" id="data" data-h10="${h10Through ?? ''}">${JSON.stringify({ ...research, prices: all, members, collected: times, ecb }).replaceAll('<', '\\u003c')}</script>
<script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>
<!--${licenses.replaceAll('--', '__')}--></body></html>`
writeFileSync('dist/index.html', page)
console.log('dist/index.html', Buffer.byteLength(page), 'bytes')

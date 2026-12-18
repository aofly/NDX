import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8')
const bundle = await build({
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
const { prices, updatedAt, h10Through } = JSON.parse(read('data/prices.json'))
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt))) {
  throw new Error('Missing or invalid snapshot time')
}
for (const key of ['NDX', 'SPX', 'GOLD', 'CNY']) {
  const rows = prices[key]
  if (
    !Array.isArray(rows) ||
    rows.length < 10000 ||
    rows.some(
      ([d, p], i) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(d) || (i && d <= rows[i - 1][0]) || !Number.isFinite(p) || p <= 0,
    )
  )
    throw new Error('Invalid observations: ' + key)
}
if (h10Through && h10Through !== prices.CNY.at(-1)[0]) throw Error('H.10 date mismatch')
const research = JSON.parse(read('data/research.json'))
const members = JSON.parse(read('data/members.json'))
const latest = JSON.parse(read('data/latest.json'))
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
  const quote = latest[key]
  if (!quote || !Number.isFinite(Date.parse(quote[0])) || !(quote[1] > 0 && quote[2] > 0))
    throw Error('Invalid quote ' + key)
  if (n && (members[key]?.members.length < n || !members[key] || !research.total[key]))
    throw Error('Incomplete index ' + key)
  for (const rows of n ? [all[key], research.total[key]] : [all[key]]) {
    if (
      !rows ||
      rows.length < 1500 ||
      rows.some(
        ([d, p], i) =>
          !Number.isFinite(p) || p <= 0 || !Number.isFinite(Date.parse(d)) || (i && rows[i - 1][0] >= d),
      )
    )
      throw Error('Incomplete daily history ' + key)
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
<header></header><section class="market-strip" aria-label="最新参考行情" hidden>
<div class="market-strip-label"><span>最新参考行情</span><span class="market-index-links"></span><a href="https://www.tradingview.com/markets/" target="_blank" rel="noopener">行情由 TradingView 提供 ↗</a></div>
<iframe id="market-quotes" title="TradingView 市场参考行情" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin-when-cross-origin"></iframe><p class="market-offline">当前离线，可继续查看已归档的历史数据。</p></section><main></main><footer></footer><dialog aria-labelledby="dialog-title"></dialog>
<noscript>请启用 JavaScript 以查看行情并计算投资指标。</noscript>
<script type="application/json" id="data" data-updated="${updatedAt}" data-h10="${h10Through ?? ''}">${JSON.stringify({ ...research, prices: all, members, latest }).replaceAll('<', '\\u003c')}</script>
<script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>
<!--${licenses.replaceAll('--', '__')}--></body></html>`
writeFileSync('dist/index.html', page)
console.log('dist/index.html', Buffer.byteLength(page), 'bytes')

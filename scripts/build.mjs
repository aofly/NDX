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
const { prices, updatedAt } = JSON.parse(read('data/prices.json'))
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
const licenses = ['lucide', '@fontsource-variable/inter']
  .map((x) => read('node_modules/' + x + '/LICENSE'))
  .join('\n')
mkdirSync('dist', { recursive: true })
const page = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="纳斯达克100、标普500、黄金及美元兑人民币的历史行情与长期投资研究。查看收益日历、回撤、滚动收益及定投表现。">
<title>长线视界 · 全球资产研究</title>
<style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-display:swap}
${read('src/style.css')}</style></head><body>
<header></header><main></main><footer></footer><dialog></dialog>
<noscript>请启用 JavaScript 以查看行情并计算投资指标。</noscript>
<script type="application/json" id="data" data-updated="${updatedAt}">${JSON.stringify(prices).replaceAll('<', '\\u003c')}</script>
<script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>
<!--${licenses.replaceAll('--', '__')}--></body></html>`
writeFileSync('dist/index.html', page)
console.log('dist/index.html', Buffer.byteLength(page), 'bytes')

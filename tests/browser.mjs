import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const html = readFileSync('dist/index.html')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' })
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(html)
})
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  const click = (selector) => page.locator(selector).first().click({ timeout: 4000 })
  const nav = (i) => click(`nav [data-go="${i}"]`)
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.context().setOffline(true)
  for (const action of ['theme', 'log', 'expand', 'expand', 'dates']) await click(`[data-do=${action}]`)
  await page.fill('[name=a]', '2021-12-31')
  await page.fill('[name=b]', '2022-12-31')
  await click('#dates button')
  assert.match(await page.innerText('.metrics'), /-32.97%/)
  await click('[data-ma="50"]')
  await click('[data-ma="200"]')
  const download = page.waitForEvent('download')
  await click('[data-do=csv]')
  const csv = readFileSync(await (await download).path(), 'utf8')
  assert.ok(csv.includes('2021-12-31,16320.08,16102.1192,14835.2164'))
  await click('[data-do=sources]')
  await click('[data-do=close]')
  await nav(1)
  await click('[data-year="2024"]')
  assert.match(await page.innerText('.metrics'), /24.88%/)
  await nav(3)
  await click('[data-window="10"]')
  await nav(4)
  await click('[data-asset=CNY]')
  await nav(5)
  await page.selectOption('[name=currency]', 'CNY')
  await page.fill('[name=amount]', '2000')
  await click('#invest button')
  assert.match(await page.innerText('.metrics'), /¥/)
  for (const width of [320, 390, 650, 860, 1024, 1260]) {
    await page.setViewportSize({ width, height: 860 })
    for (let i = 0; i < 6; i++) {
      await nav(i)
      if (!i) for (const key of ['GOLD', 'CNY', 'SPX', 'NDX']) await click('[data-asset=' + key + ']')
      if (i !== 1) await page.waitForSelector('#chart svg')
      const [actual, bad] = await page.evaluate(() => [
        document.body.scrollWidth,
        /NaN|Infinity|undefined/.test(document.body.innerText),
      ])
      assert.equal(actual, width, `horizontal overflow in page ${i} at ${width}px`)
      assert.equal(bad, false)
    }
  }
  assert.deepEqual(errors, [])
  console.log('Offline interactions and viewport checks passed.')
} finally {
  await browser.close()
  server.close()
}

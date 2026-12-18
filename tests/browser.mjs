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
  const toggleColors = () => click('[data-do=marketColors]')
  const style = (selector, property = 'color') =>
    page
      .locator(selector)
      .first()
      .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property)
  const checkPalette = async (up, down, green) => {
    assert.equal(await style('[data-do=marketColors] path:first-child', 'stroke'), up)
    assert.equal(await style('[data-do=marketColors] path:last-child', 'stroke'), down)
    assert.equal(await style('.asof i', 'background-color'), green)
    assert.equal(await style('.year.up'), up)
    assert.equal(await style('.year.down polyline', 'stroke'), down)
    assert.equal(await style('.metrics .down'), down)
    assert.equal(await style('.asset .spark polyline', 'stroke'), await style('.change'))
    const gradient = await style('.gradient', 'background-image')
    assert.ok(gradient.includes(down) && gradient.indexOf(down) < gradient.indexOf(up))
  }
  const red = 'rgb(255, 105, 126)',
    green = 'rgb(39, 212, 160)'
  const lightRed = 'rgb(219, 56, 82)',
    lightGreen = 'rgb(0, 136, 97)'
  await checkPalette(red, green, green)
  const heat = await style('.heat td.up', 'background-color')
  const metrics = await page.innerText('.metrics')
  await toggleColors()
  await checkPalette(green, red, green)
  assert.notEqual(await style('.heat td.up', 'background-color'), heat)
  assert.equal(await page.innerText('.metrics'), metrics)
  await click('[data-do=theme]')
  await page.reload()
  await checkPalette(lightGreen, lightRed, lightGreen)
  await nav(2)
  await page.waitForSelector('#chart svg')
  assert.equal(await style('#wash stop', 'stop-color'), lightRed)
  await toggleColors()
  assert.equal(await style('#wash stop', 'stop-color'), lightGreen)
  assert.equal(await style('#chart path[stroke-width="2"]', 'stroke'), lightGreen)
  await page.reload()
  await checkPalette(lightRed, lightGreen, lightGreen)
  await click('[data-do=theme]')
  await checkPalette(red, green, green)
  assert.equal(await style('.heat td.up', 'background-color'), heat)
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
  const snapshot = JSON.parse(readFileSync('data/prices.json'))
  assert.equal(await page.getAttribute('footer time', 'datetime'), snapshot.updatedAt)
  assert.equal(await page.getAttribute('dialog time', 'datetime'), snapshot.updatedAt)
  for (const rows of Object.values(snapshot.prices))
    assert.ok((await page.innerText('dialog')).includes('最新行情 ' + rows.at(-1)[0]))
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
  await toggleColors()
  assert.equal(await page.inputValue('[name=amount]'), '2000')
  assert.equal(await page.inputValue('[name=currency]'), 'CNY')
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

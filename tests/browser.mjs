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
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  p.setDefaultTimeout(10000)
  // Keep product regression checks independent of the provider's network and market hours.
  const providers = /^https:\/\/(qt\.gtimg\.cn|api\.frankfurter\.dev|api\.gold-api\.com)\//
  await p.context().route(providers, (route) => route.abort())
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  const click = (s) => p.locator(s).first().click()
  const nav = (i) => click('nav [data-go="' + i + '"]')
  const view = async (label) => {
    const [width, w, invalid] = await p.evaluate(() => [
      innerWidth,
      document.body.scrollWidth,
      /NaN|Infinity|undefined|\[object Object\]/.test(document.body.innerText),
    ])
    assert.equal(w, width, 'overflow on ' + label + ' at ' + width + 'px, actual ' + w)
    assert.ok(!invalid, 'invalid values on ' + label)
    assert.equal(await p.locator('.plot:not(:has(svg)), canvas').count(), 0, 'non-vector chart on ' + label)
    assert.deepEqual(errors, [])
  }
  const style = (sel, name = 'color') =>
    p
      .locator(sel)
      .first()
      .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), name)
  const url = process.env.TEST_SITE_URL || 'http://127.0.0.1:' + server.address().port
  if (process.env.LIVE_QUOTES === '1') {
    const live = await browser.newPage()
    live.on('pageerror', (e) => errors.push(e))
    await live.goto(url)
    const wait = () => live.waitForSelector('.watch [data-do=refresh]:enabled')
    await wait()
    assert.equal(await live.locator('iframe').count(), 0)
    await live.locator('header [data-do=sources]').click()
    assert.match(await live.innerText('.quote-summary'), /9 \/ 9/)
    await live.locator('[data-do=close]').click()
    const values = {}
    const check = async (k) => {
      await live.locator('[data-asset=' + k + ']').click()
      const value = await live.innerText('.quote strong')
      assert.equal(value, await live.innerText('.chosen .wq b'))
      assert.equal(await live.innerText('.quote b'), await live.innerText('.chosen .wq span'))
      assert.doesNotMatch(await live.innerText('#current'), /历史归档|失败|异常/)
      return Number(value.replaceAll(',', ''))
    }
    for (const k of await live.locator('.watchrow').evaluateAll((rows) => rows.map((r) => r.dataset.asset)))
      values[k] = await check(k)
    await live.locator('[data-asset=GOLD]').click()
    await live.locator('[data-basis=CNY]').click()
    for (const k of ['GOLD', 'SILVER']) {
      const converted = await check(k)
      assert.ok(Math.abs(converted - (values[k] * values.CNY) / 31.1034768) < (k === 'GOLD' ? 0.02 : 0.001))
    }
    await live.route(providers, (route) => route.abort())
    const lastGood = await live.innerText('.quote strong')
    await live.locator('.watch [data-do=refresh]').click()
    await wait()
    assert.match(await live.innerText('#current'), /获取失败.*留用/)
    assert.equal(await live.innerText('.quote strong'), lastGood)
    console.log(
      'Validated nine source responses, quote consistency, metal conversions and last-good retention on ' +
        url,
    )
    await live.close()
  }
  await p.goto(url)
  assert.match(await p.title(), /远观/)
  const snapshot = JSON.parse(readFileSync('data/prices.json'))
  const version = JSON.parse(readFileSync('package.json')).version
  assert.equal(await p.getAttribute('meta[name=version]', 'content'), version)
  assert.equal(await p.locator('.watchrow').count(), 9)
  await p.waitForSelector('#chart svg')
  const favicon = await p.getAttribute('link[rel=icon]', 'href')
  assert.equal(favicon, 'data:image/svg+xml;base64,' + readFileSync('src/logo.svg').toString('base64'))
  assert.ok(await p.locator('.brand svg').isVisible())
  const verifyCalendar = async () => {
    const rows = await p.evaluate(() =>
      Array.from(document.querySelectorAll('.year'), (card, i) => ({
        fill: getComputedStyle(card).backgroundColor,
        cell: getComputedStyle(document.querySelectorAll('.heat tbody tr')[i].lastElementChild)
          .backgroundColor,
        value: parseFloat(card.querySelector('strong').textContent),
      })),
    )
    for (const row of rows) assert.equal(row.fill, row.cell)
    // These two positive years must differ in strength in each colour mode.
    const gains = rows.filter((r) => r.value > 0).sort((a, b) => a.value - b.value)
    assert.ok(gains.length > 1)
    const panel = await style('.focus', 'background-color')
    const rgb = (c) => c.match(/\d+/g).map(Number)
    const contrast = (c) => Math.hypot(...rgb(c).map((v, i) => v - rgb(panel)[i]))
    assert.ok(contrast(gains.at(-1).fill) > contrast(gains[0].fill))
  }
  await verifyCalendar()
  const heat = await style('.heat td.up', 'background-color')
  const m = await p.innerText('.metrics')
  await click('[data-do=marketColors]')
  assert.notEqual(await style('.heat td.up', 'background-color'), heat)
  assert.equal(await p.innerText('.metrics'), m)
  await verifyCalendar()
  await click('[data-do=theme]')
  await p.reload()
  assert.equal(await style('.year.up'), 'rgb(52, 215, 172)')
  assert.equal(await style('.year.down'), 'rgb(255, 116, 132)')
  await verifyCalendar()
  await click('[data-do=theme]')
  await click('[data-do=marketColors]')
  assert.equal(await style('.heat td.up', 'background-color'), heat)
  for (const [width, deviceScaleFactor] of [
    [1280, 2],
    [390, 3],
  ]) {
    const screen = await browser.newPage({
      viewport: { width, height: 844 },
      deviceScaleFactor,
      isMobile: width < 500,
      hasTouch: width < 500,
    })
    screen.on('pageerror', (e) => errors.push(e))
    await screen.context().route(providers, (route) => route.abort())
    await screen.goto(url)
    await screen.locator('[data-period="36"]').click()
    await screen.waitForSelector('#chart svg')
    assert.equal(await screen.evaluate(() => devicePixelRatio), deviceScaleFactor)
    assert.equal(await screen.locator('canvas').count(), 0)
    assert.ok(
      await screen
        .locator('#chart svg path')
        .evaluateAll((paths) => paths.some((path) => path.getTotalLength() > 500)),
    )
    assert.equal(await screen.locator('.year svg polyline[vector-effect="non-scaling-stroke"]').count(), 6)
    await screen.locator('[data-asset=SPX]').click()
    await screen.locator('[data-period="0"]').click()
    assert.equal(+(await screen.getAttribute('#chart', 'data-len')), snapshot.prices.SPX.length)
    await screen.close()
  }
  await p.waitForSelector('.watch [data-do=refresh]:enabled')
  assert.equal(await p.locator('iframe').count(), 0)
  await click('[data-asset=GOLD]')
  await click('.quote-meta [data-basis=CNY]')
  const ecb = JSON.parse(readFileSync('data/ecb.json'))
  const fx = [...snapshot.prices.CNY, ...ecb.rates.filter((x) => x[0] > snapshot.prices.CNY.at(-1)[0])]
  const [date, gold] = snapshot.prices.GOLD.findLast(([d]) => d <= fx.at(-1)[0])
  assert.equal(await p.innerText('.asof time'), date)
  assert.equal(
    await p.innerText('.quote strong'),
    ((gold * fx.findLast(([d]) => d <= date)[1]) / 31.1034768).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  )
  assert.equal(await p.innerText('.quote strong'), await p.innerText('.watchrow.chosen .wq b'))
  assert.match(await p.innerText('#current'), /获取失败/)
  await click('.quote-meta [data-basis=local]')
  await click('[data-asset=NDX]')
  await p.context().setOffline(true)
  for (const a of ['log', 'events', 'expand', 'expand', 'log', 'dates']) await click('[data-do=' + a + ']')
  await p.fill('[name=a]', '2021-12-31')
  await p.fill('[name=b]', '2022-12-31')
  await click('#dates button')
  assert.match(await p.innerText('.metrics'), /-32.97%/)
  await click('[data-ma="50"]')
  await click('[data-ma="200"]')
  const download = p.waitForEvent('download')
  await click('[data-do=csv]')
  const csv = readFileSync(await (await download).path(), 'utf8')
  assert.ok(csv.includes('2021-12-31,16320.08,16102.1192,14835.2164'))
  await click('[data-do=sources]')
  await click('dialog > details summary')
  for (const xs of Object.values(snapshot.prices))
    assert.ok((await p.innerText('dialog')).includes(xs.at(-1)[0]))
  await click('[data-do=close]')
  await click('[data-year="2024"]')
  assert.match(await p.innerText('.metrics'), /24.88%/)
  await click('[data-period="120"]')
  for (const k of ['SPX', 'GOLD', 'CNY', 'CSI300', 'A500', 'CSI500', 'STAR', 'SILVER', 'NDX']) {
    await click('[data-asset=' + k + ']')
    await view(k)
  }
  await click('[data-do=settings]')
  await p.fill('[name=ma]', '93')
  await p.check('[name=high]')
  await p.check('[name=shade]')
  await click('#settings button')
  assert.ok(await p.locator('[data-ma="93"]').isVisible())
  await click('[data-period="360"]')
  await click('[data-do=learn]')
  await p.fill('[name=glossary]', 'XIRR')
  assert.ok(await p.locator('.definition:visible').count())
  await click('[data-do=close]')
  await click('.heat [data-calendar]')
  assert.match(await p.innerText('dialog'), /持有时间/)
  await click('[data-do=close]')
  await nav(1)
  for (const [key, n] of Object.entries({
    NDX: 100,
    SPX: 500,
    CSI300: 300,
    A500: 500,
    CSI500: 500,
    STAR: 50,
  })) {
    await p.selectOption('[name=asset]', key)
    assert.ok((await p.locator('.members tbody tr').count()) >= n)
    await click('[data-view=cap]')
    await view(key + ' members')
  }
  await p.selectOption('[name=asset]', 'NDX')
  await click('[data-sector=count]')
  await click('[data-sector=cap]')
  assert.match(await p.innerText('main'), /万亿美元/)
  await p.fill('[name=query]', '苹果')
  assert.equal(await p.locator('.members tbody tr').count(), 1)
  await p.fill('[name=query]', 'AAPL')
  assert.equal(await p.locator('.members tbody tr').count(), 1)
  await p.fill('[name=query]', '')
  await p.selectOption('[name=sort]', 'minus')
  await nav(2)
  await click('[data-tab=value]')
  for (const key of ['SPX', 'A500', 'STAR', 'GOLD', 'NDX']) {
    await p.selectOption('[name=asset]', key)
    if (['SPX', 'A500'].includes(key)) {
      for (const field of ['pe', 'yield', 'main']) await click('[data-valuation=' + field + ']')
      await click('main details summary')
    }
    await view('valuation ' + key)
  }
  await click('[data-tab=draw]')
  await click('[data-zoom]')
  await click('[data-tab=rolling]')
  await click('[data-years="30"]')
  assert.match(await p.innerText('main'), /历史亏损比例/)
  await click('[data-years="10"]')
  await click('[data-metric=sum]')
  await click('[data-inflation=actual]')
  await view('real returns')
  await click('[data-inflation=nominal]')
  await click('[data-basis=CNY]')
  await click('[data-dividend=total]')
  await nav(3)
  await click('[data-compare=A500]')
  for (const item of ['norm', 'draw', 'cumulative']) await click('[data-curve=' + item + ']')
  await click('[data-order=vol]')
  await click('[data-highlight=NDX]')
  await click('[data-inflation=actual]')
  assert.match(await p.innerText('main'), /汇率贡献/)
  await click('[data-inflation=nominal]')
  await click('[data-pair=metals]')
  await view('metals')
  await click('[data-pair=compare]')
  await nav(4)
  await p.fill('[name=amount]', '2000')
  await click('[data-do=marketColors]')
  assert.equal(await p.inputValue('[name=amount]'), '2000')
  await click('[data-hold=GOLD]')
  await p.selectOption('[name=rebalance]', 'year')
  await click('#invest .primary')
  assert.match(await p.innerText('.metrics'), /¥/)
  await click('[data-do=savePlan]')
  assert.ok(await p.evaluate(() => localStorage.getItem('yuanguan.plans.v1')))
  await p.selectOption('[name=frequency]', 'day')
  assert.match(await p.innerText('main'), /每日/)
  await p.waitForSelector('#distribution .metrics', { timeout: 30000 })
  await p.fill('.goal [name=rate]', '0')
  assert.match(await p.innerText('#forecast'), /250,000/)
  const report = p.waitForEvent('download')
  await click('[data-do=exportPlan]')
  assert.match(readFileSync(await (await report).path(), 'utf8'), /累计盈亏/)
  await click('[data-restore="0"]')
  assert.equal(await p.inputValue('[name=frequency]'), 'month')
  await click('[data-remove="0"]')
  assert.equal(await p.locator('.reports').count(), 0)
  await click('[data-period="120"]')
  await p.selectOption('[name=frequency]', 'once')
  await click('[data-real=real]')
  await view('real portfolio')
  await p.selectOption('[name=frequency]', 'week')
  await click('[data-real=nominal]')
  await nav(2)
  await click('[data-tab=calendar]')
  for (const width of [320, 390, 650, 860, 1024, 1260]) {
    await p.setViewportSize({ width, height: 860 })
    if (width === 390 || width === 1024) await click('[data-do=theme]')
    for (let i = 0; i < 5; i++) {
      await nav(i)
      await view('page ' + i)
      if (i === 2 && width === 390) {
        for (const tab of ['draw', 'rolling', 'value', 'calendar']) {
          await click('[data-tab=' + tab + ']')
          await view(tab)
        }
      }
    }
  }
  console.log(
    'Nine assets, six index lists, calculations, preferences, CSV, offline interactions, six screen sizes, calendar shades and 2x/3x SVG checks passed.',
  )
} finally {
  await browser.close()
  server.close()
}

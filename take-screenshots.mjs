import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const SHOP = process.env.SHOP_URL ?? 'http://localhost:5173'
const GATEWAY = process.env.GATEWAY_URL ?? 'http://localhost:8080'
const PROM = process.env.PROM_URL ?? 'http://localhost:9090'
const GRAFANA = process.env.GRAFANA_URL ?? 'http://localhost:3000'
const GRAFANA_PASS = process.env.GRAFANA_PASSWORD ?? 'admin'
const OUT = process.env.OUT_DIR ?? 'docs/screenshots'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, colorScheme: 'light' })
await ctx.addInitScript(() => { try { localStorage.setItem('orestes_dark', 'false') } catch {} })
const page = await ctx.newPage()
const failed = []

async function shot(name, fn, opts = {}) {
  try {
    await fn?.()
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: !!opts.full })
    console.log('ok  ', name)
  } catch (e) {
    failed.push(name)
    console.log('FAIL', name, '-', e.message.split('\n')[0])
  }
}
const toShop = async () => { await page.goto(`${SHOP}/#shop`); await page.waitForSelector('.card') }

await page.goto(`${SHOP}/#shop`)
await page.waitForSelector('.card')
await shot('01-home-hero', null)
await shot('02-catalog', () => page.locator('.grid').scrollIntoViewIfNeeded(), { full: true })
await shot('03-search', async () => { await page.getByLabel('Search products').fill('macro') })
await shot('04-sort-price', async () => {
  await page.getByLabel('Search products').fill('')
  const sort = page.getByLabel('Sort products')
  const opts = await sort.locator('option').allTextContents()
  const i = opts.findIndex((t) => /price/i.test(t))
  await sort.selectOption({ index: i >= 0 ? i : 1 })
})
await shot('05-filter-lenses', async () => { await page.getByRole('button', { name: 'Lenses', exact: true }).click() })
await shot('06-saved-items', async () => {
  await page.getByLabel(/^Save /).first().click()
  await page.getByLabel(/^Save /).nth(1).click()
  await page.getByRole('button', { name: /Saved/ }).click()
})
await shot('07-product-popup', async () => {
  await page.getByRole('button', { name: 'All', exact: true }).click().catch(() => {})
  await page.getByLabel(/^View /).first().click()
  await page.waitForSelector('.modal')
})
await page.getByLabel('Close').click().catch(() => {})
await shot('09-cart-empty', async () => { await toShop(); await page.locator('.cartbtn').click(); await page.waitForSelector('.drawer') })
await page.getByLabel('Close cart').click().catch(() => {})
await shot('08-add-to-cart-toast', async () => {
  await page.getByRole('button', { name: 'Add to cart' }).first().click()
  await page.waitForSelector('.toast[data-show="true"]')
})
await page.getByRole('button', { name: 'Add to cart' }).nth(2).click()
await shot('10-cart-items', async () => { await page.locator('.cartbtn').click(); await page.waitForSelector('.drawer') })
await shot('11-promo-applied', async () => {
  await page.getByLabel('Promo code').fill('ORESTES10')
  await page.getByRole('button', { name: 'Apply' }).click()
})
await shot('12-order-placed', async () => {
  await page.getByPlaceholder('you@example.com').fill('demo@example.com')
  await page.getByRole('button', { name: /^Place order/ }).click()
  await page.waitForSelector('text=/Order #\\d+/')
})
await page.getByLabel('Close cart').click().catch(() => {})
await shot('13-orders', async () => { await page.goto(`${SHOP}/#orders`); await page.waitForSelector('text=/Cancel order/') })
await shot('14-order-cancelled', async () => { await page.getByRole('button', { name: 'Cancel order' }).first().click() })
await shot('15-dark-mode', async () => { await toShop(); await page.getByLabel('Toggle dark mode').click() })
await page.getByLabel('Toggle dark mode').click()
await shot('16-mobile', async () => { await page.setViewportSize({ width: 390, height: 844 }); await toShop() })
await page.setViewportSize({ width: 1280, height: 860 })
await shot('17-gateway-status', async () => { await page.goto(`${SHOP}/#status`); await page.waitForTimeout(1500) })
await shot('18-swagger', async () => { await page.goto(`${GATEWAY}/swagger/index.html`); await page.waitForSelector('.swagger-ui') }, { full: true })
await shot('19-prometheus-targets', async () => { await page.goto(`${PROM}/targets`); await page.waitForTimeout(1500) }, { full: true })
await shot('20-grafana', async () => {
  await page.goto(`${GRAFANA}/login`)
  if (await page.locator('input[name="user"]').count()) {
    await page.fill('input[name="user"]', 'admin')
    await page.fill('input[name="password"]', GRAFANA_PASS)
    await page.keyboard.press('Enter')
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 10000 })
    const skip = page.getByRole('button', { name: /skip/i })
    if (await skip.count()) await skip.click().catch(() => {})
  }
  await page.goto(`${GRAFANA}/dashboards`); await page.waitForTimeout(2000)
})

await browser.close()
console.log(failed.length ? `\n${failed.length} failed: ${failed.join(', ')}` : '\nAll 20 screenshots saved to ' + OUT)

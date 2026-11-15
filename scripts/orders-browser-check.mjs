// Run against VITE_DEMO=1 npm run dev. Uses demo orders only.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await page.goto(process.env.ORDERS_TEST_URL ?? 'http://127.0.0.1:5173/?page=orders')
  await page.getByRole('button', { name: /^Done/ }).click()
  const card = page.getByRole('article', { name: 'Phone case', exact: true })
  const confirm = page.getByRole('alertdialog', { name: 'Delete this order?' })
  const swipe = async (dx, dy = 0) => {
    await card.dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 270, clientY: 330 }] })
    await card.dispatchEvent('touchmove', { touches: [{ identifier: 1, clientX: 270 + dx, clientY: 330 + dy }] })
    await card.dispatchEvent('touchend', { touches: [] })
  }
  for (const [dx, dy] of [[-40, 0], [100, 0], [-20, 100]]) {
    await swipe(dx, dy)
    assert.equal(await confirm.count(), 0, 'Short, rightward and vertical gestures must not delete')
  }
  await swipe(-110)
  await confirm.waitFor({ timeout: 3000 })
  assert.equal(await card.count(), 1, 'Swiping must ask before deleting')
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await card.count(), 1)
  await swipe(-110)
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
  await card.waitFor({ state: 'hidden' })
  assert.equal(await page.getByRole('article', { name: 'Desk lamp', exact: true }).count(), 1)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await page.screenshot({ path: '/tmp/orders-swipe-mobile.png', fullPage: true })
  await page.getByRole('button', { name: /^On the way/ }).click()
  assert.equal(await page.locator('.order-list > .swipe').count(), 0, 'Outstanding orders have no delete swipe')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(process.env.ORDERS_TEST_URL ?? 'http://127.0.0.1:5173/?page=orders')
  await page.getByRole('button', { name: /^Done/ }).click()
  assert.equal(await page.locator('.order-list > .swipe').count(), 0, 'Desktop keeps its existing cards')
  console.log('PASS: Done swipe threshold, directions, confirmation, Cancel, deletion, mobile layout and desktop scope')
} finally {
  await browser.close()
}

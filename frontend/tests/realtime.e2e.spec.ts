import { expect, test, type Page } from '@playwright/test'

test.use({ trace: 'off', video: 'off', screenshot: 'off' })
async function open(page: Page, staff: boolean) {
  const store = (await (await page.request.get('/api/stores')).json()).dataResponse
  expect(store.name).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(store.name).toBe(process.env.FOMART_E2E_STORE)
  const response = await page.request.post(staff ? '/api/auth/login-pin' : '/api/auth/login', {
    data: staff ? { phone: '0900000002', pin: '1234' } : { phone: '0900000001', password: 'Test@123' },
  })
  expect(response.status()).toBe(200)
  const session = (await response.json()).dataResponse
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), session)
  await page.goto('/')
  return { Authorization: 'Bearer ' + session.accessToken }
}
test('Realtime E01 E02 pending sale appears and disappears on another till without reload', async ({ page, browser, baseURL }) => {
  test.setTimeout(45000)
  const second = await browser.newContext({ baseURL })
  try {
    const other = await second.newPage()
    const headers = await open(other, false)
    const product = await other.request.post('/api/products', { headers, data: {
      name: 'Sữa SignalR', units: [{ name: 'hộp', isBase: true, factor: 1, salePrice: 10000, isDefaultPurchase: true }],
    } })
    expect(product.status()).toBe(201)
    const milk = (await product.json()).dataResponse
    const unitId = milk.units[0].id
    for (const [locationId, qty] of [[1,3],[2,12]]) {
      const receipt = await other.request.post('/api/goods-receipts', { headers, data: {
        locationId, lines: [{ unitId, qty, unitPrice: 8000 }],
      } })
      expect(receipt.status()).toBe(201)
      const path = '/api/goods-receipts/' + (await receipt.json()).dataResponse.id + '/complete'
      expect((await other.request.post(path, { headers, data: { confirmExpiryWarning: true } })).ok()).toBe(true)
    }
    await other.goto('/ton-kho/' + milk.id)
    await expect(other.getByText('15 hộp', { exact: true }).first()).toBeVisible()
    await open(page, true)
    await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
    await expect(other.locator('[data-sync="online"]')).toHaveCount(1)
    const id = '019c2222-1000-7000-9000-000000000051'
    const res = await other.request.post('/api/sales', { headers, data: {
      id, paymentMethod: 'transfer', lines: [{ unitId, qty: 8 }],
    } })
    expect(res.status()).toBe(201)
    const code = (await res.json()).dataResponse.code
    const pending = page.getByText(code, { exact: true })
    await expect(pending).toBeVisible({ timeout: 3000 })
    const confirmed = page.waitForResponse(r => r.url().endsWith('/' + id + '/confirm-payment'))
    await page.getByRole('listitem').filter({ hasText: code }).getByRole('button', { name: 'Đã nhận tiền' }).click()
    expect((await confirmed).status()).toBe(200)
    await expect(other.getByText('7 hộp', { exact: true }).first()).toBeVisible({ timeout: 3000 })
    await expect(pending).toHaveCount(0, { timeout: 3000 })
    expect((await other.request.post('/api/sales/' + id + '/cancel', { headers, data: { reason: 'E02' } })).ok()).toBe(true)
    await expect(other.getByText('15 hộp', { exact: true }).first()).toBeVisible({ timeout: 3000 })
    const stocks = (await (await other.request.get('/api/products/' + milk.id, { headers })).json()).dataResponse.stocks
    expect(stocks.find((s: { locationId: number }) => s.locationId === 1).qty).toBe(8)
    expect(stocks.find((s: { locationId: number }) => s.locationId === 2).qty).toBe(7)
    await expect(pending).toHaveCount(0, { timeout: 3000 })
    await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
  } finally { await second.close() }
})
test('Realtime E03 E05 failed connection leaves HTTP and manual refresh usable', async ({ page }) => {
  await page.route('**/api/hubs/changes/**', route => route.abort())
  await open(page, true)
  const retry = page.getByRole('button', { name: 'Làm mới dữ liệu' })
  await expect(retry).toBeVisible()
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  }
  const refreshed = page.waitForResponse(r => r.url().includes('/api/sales?') && r.status() === 200)
  await retry.press('Enter')
  await refreshed
  await page.unroute('**/api/hubs/changes/**')
  await expect(page.locator('[data-sync="online"]')).toHaveCount(1, { timeout: 15000 })
  await expect(retry).toHaveCount(0)
})

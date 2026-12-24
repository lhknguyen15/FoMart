import { expect, test, type Page } from '@playwright/test'

test.use({ trace: 'off', video: 'off', screenshot: 'off' })
async function open(page: Page, staff: boolean, phone = '0900000002') {
  const store = (await (await page.request.get('/api/stores')).json()).dataResponse
  expect(store.name).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(store.name).toBe(process.env.FOMART_E2E_STORE)
  const response = await page.request.post(staff ? '/api/auth/login-pin' : '/api/auth/login', {
    data: staff ? { phone, pin: '1234' } : { phone: '0900000001', password: 'Test@123' },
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

async function fixture(owner: Page, name: string) {
  const headers = await open(owner, false)
  async function post(path: string, data: unknown) {
    const response = await owner.request.post('/api/' + path, { headers, data })
    expect(response.ok(), path).toBe(true)
    return (await response.json()).dataResponse
  }
  const milk = await post('products', { name, trackExpiry: true, units: [
    { name: 'hộp', isBase: true, factor: 1, salePrice: 10000, isDefaultPurchase: true },
  ] })
  const unitId = milk.units[0].id
  for (const [locationId, qty, lotNo, days] of [[1, 3, 'K', 5], [2, 12, 'W', 10]] as const) {
    const expiryDate = new Date(Date.now() + (24 * days + 7) * 3600000).toISOString().slice(0, 10)
    const receipt = await post('goods-receipts', { locationId, lines: [{ unitId, qty, lotNo, expiryDate, unitPrice: 8000 }] })
    await post('goods-receipts/' + receipt.id + '/complete', { confirmExpiryWarning: true })
  }
  async function checkStock(shelf: number, warehouse: number) {
    const result = await owner.request.get('/api/products/' + milk.id, { headers })
    const stocks = (await result.json()).dataResponse.stocks
    for (const [id, qty] of [[1, shelf], [2, warehouse]]) {
      expect(stocks.find((s: { locationId: number }) => s.locationId === id)?.qty ?? 0).toBe(qty)
    }
  }
  return { headers, post, unitId, checkStock, url: '/ton-kho/' + milk.id }
}

async function addToCart(page: Page, name: string, count: number) {
  await page.getByPlaceholder('Tìm theo tên hoặc gõ mã').fill(name)
  await page.getByRole('button').filter({ hasText: name }).first().click()
  for (let i = 1; i < count; i++) await page.getByLabel('Thêm một ' + name).click()
  await expect(page.getByLabel('Số lượng ' + count, { exact: true })).toBeVisible()
}

test('Realtime E01 E02 three sessions create, confirm and cancel through the UI', async ({ page, browser, baseURL }) => {
  test.setTimeout(60000)
  const owner = await browser.newPage({ baseURL })
  const seller = await browser.newPage({ baseURL })
  try {
    const name = 'Sữa Ba Quầy'
    const f = await fixture(owner, name)
    const phone = '0901100081'
    await f.post('users', { phone, name: 'Quầy B', role: 'staff', pin: '1234' })
    await owner.goto(f.url)
    await expect(owner.getByText('15 hộp', { exact: true }).first()).toBeVisible()
    await open(page, true)
    await open(seller, true, phone)
    for (const tab of [page, seller, owner]) await expect(tab.locator('[data-sync="online"]')).toHaveCount(1)
    const input = page.getByPlaceholder('Tìm theo tên hoặc gõ mã')
    await input.focus()
    await addToCart(seller, name, 8)
    const created = seller.waitForResponse(r => r.url().endsWith('/api/sales') && r.request().method() === 'POST')
    await seller.getByRole('button', { name: 'Chuyển khoản', exact: true }).click()
    const sale = (await (await created).json()).dataResponse
    expect(sale.total).toBe(80000)
    const row = page.getByRole('listitem').filter({ hasText: sale.code })
    await expect(row).toBeVisible({ timeout: 3000 })
    await expect(input).toBeFocused()
    await f.checkStock(3, 12)
    await seller.getByRole('link', { name: 'Xem hóa đơn' }).click()
    await expect(seller.getByText('Chờ chuyển khoản', { exact: true })).toBeVisible()
    await row.getByRole('button', { name: 'Đã nhận tiền' }).click()
    await Promise.all([
      expect(seller.getByText('Đã thanh toán', { exact: true })).toBeVisible({ timeout: 3000 }),
      expect(owner.getByText('7 hộp', { exact: true }).first()).toBeVisible({ timeout: 3000 }),
      expect(row).toHaveCount(0, { timeout: 3000 }),
    ])
    await f.checkStock(0, 7)
    await owner.goto('/hoa-don/' + sale.id)
    await owner.getByRole('button', { name: 'Hủy hóa đơn', exact: true }).click()
    await owner.getByPlaceholder('Bán nhầm, trùng hóa đơn…').fill('Bán nhầm tại quầy B')
    await owner.getByRole('button', { name: 'Xác nhận hủy hóa đơn' }).click()
    await expect(seller.getByText('Đã hủy', { exact: true })).toBeVisible({ timeout: 3000 })
    await f.checkStock(8, 7)
  } finally {
    await seller.close()
    await owner.close()
  }
})

for (const offline of [false, true]) {
  test('Realtime E03 reconciles a missed transfer after losing ' + (offline ? 'all network' : 'SignalR'), async ({ page, context, browser, baseURL }) => {
    test.setTimeout(60000)
    const owner = await browser.newPage({ baseURL })
    try {
      const f = await fixture(owner, offline ? 'Sữa ngoại tuyến' : 'Sữa mất kênh')
      await open(page, true)
      if (!offline) await page.route('**/api/hubs/changes/**', route => route.abort())
      await page.goto(f.url)
      await expect(page.getByText('3 hộp', { exact: true }).first()).toBeVisible()
      if (offline) {
        await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
        await context.setOffline(true)
        await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)
      }
      await expect(page.getByRole('button', { name: 'Làm mới dữ liệu' })).toBeVisible()
      await f.post('transfers', { requestId: crypto.randomUUID(), fromLocationId: 2, toLocationId: 1, lines: [{ unitId: f.unitId, qty: 4 }] })
      await expect(page.getByText('3 hộp', { exact: true }).first()).toBeVisible()
      if (offline) await context.setOffline(false)
      else await page.unroute('**/api/hubs/changes/**')
      await expect(page.locator('[data-sync="online"]')).toHaveCount(1, { timeout: 15000 })
      for (const qty of [7, 8]) await expect(page.getByText(qty + ' hộp', { exact: true }).first()).toBeVisible()
      await f.checkStock(7, 8)
    } finally {
      await context.setOffline(false)
      await owner.close()
    }
  })
}


test('Realtime E02 E04 discard pending payment and revoke a cashier with a live cart', async ({ page, browser, baseURL }) => {
  test.setTimeout(90000)
  const owner = await browser.newPage({ baseURL })
  const seller = await browser.newPage({ baseURL })
  try {
    const f = await fixture(owner, 'Sữa đổi ca')
    const phone = '0901100082'
    const name = 'Quầy A đổi ca'
    await f.post('users', { phone, name, role: 'staff', pin: '1234' })
    const snack = 'Bánh đổi ca'
    await f.post('products', { name: snack, units: [
      { name: 'gói', isBase: true, factor: 1, salePrice: 5000, isDefaultPurchase: true },
    ] })
    await open(page, true, phone)
    await open(seller, true)
    await addToCart(page, snack, 2)
    const cart = page.getByRole('list', { name: 'Giỏ hàng' })
    await expect(cart).toContainText(snack)
    await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
    await addToCart(seller, 'Sữa đổi ca', 8)
    const created = seller.waitForResponse(r => r.url().endsWith('/api/sales') && r.request().method() === 'POST')
    await seller.getByRole('button', { name: 'Chuyển khoản', exact: true }).click()
    const sale = (await (await created).json()).dataResponse
    const pending = page.getByText(sale.code, { exact: true })
    await expect(pending).toBeVisible({ timeout: 3000 })
    await seller.getByRole('listitem').filter({ hasText: sale.code }).getByRole('button', { name: 'Bỏ', exact: true }).click()
    await expect(pending).toHaveCount(0, { timeout: 3000 })
    await f.checkStock(3, 12)
    await expect(cart).toContainText(snack)
    await expect(cart.getByLabel('Số lượng 2')).toBeVisible()
    const users = await owner.request.get('/api/users?includeInactive=true', { headers: f.headers })
    const staff = (await users.json()).dataResponse.find((u: { phone: string }) => u.phone === phone)
    const disabled = await owner.request.put('/api/users/' + staff.id, {
      headers: f.headers, data: { name, version: staff.version, isActive: false },
    })
    expect(disabled.status()).toBe(200)
    await page.waitForURL(/dang-nhap/, { timeout: 40000 })
    await page.getByLabel('Số điện thoại', { exact: true }).fill('0900000002')
    await page.getByText('PIN', { exact: true }).click()
    await page.locator('input[type=password]').fill('1234')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
    await expect(page.getByText('Giỏ trống')).toBeVisible()
    await expect(page.getByText(snack)).toHaveCount(0)
    await expect(pending).toHaveCount(0)
  } finally {
    await seller.close()
    await owner.close()
  }
})

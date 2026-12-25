import { expect, test, type Page } from '@playwright/test'

test.use({ trace: 'off', video: 'off', screenshot: 'off' })

async function till(page: Page) {
  const api = page.request
  const store = (await (await api.get('/api/stores')).json()).dataResponse
  expect(store.name).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(store.name).toBe(process.env.FOMART_E2E_STORE)
  const login = await api.post('/api/auth/login', { data: { phone: '0900000001', password: 'Test@123' } })
  expect(login.status()).toBe(200)
  const session = (await login.json()).dataResponse
  const headers = { Authorization: 'Bearer ' + session.accessToken }
  async function post(path: string, data: unknown) {
    const res = await api.post('/api/' + path, { headers, data })
    expect(res.ok(), path).toBe(true)
    return (await res.json()).dataResponse
  }
  const name = 'Sữa Offline ' + crypto.randomUUID().slice(0, 8)
  const product = await post('products', { name, trackExpiry: true, units: [
    { name: 'hộp', isBase: true, factor: 1, salePrice: 10000, isDefaultPurchase: true },
  ] })
  const unitId = product.units[0].id
  for (const [locationId, qty, lotNo, days] of [[1, 3, 'K', 5], [2, 12, 'W', 10]] as const) {
    const expiryDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
    const receipt = await post('goods-receipts', { locationId, lines: [{ unitId, qty, lotNo, expiryDate, unitPrice: 8000 }] })
    await post('goods-receipts/' + receipt.id + '/complete', { confirmExpiryWarning: true })
  }
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), session)
  await page.goto('/')
  await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
  const search = page.getByPlaceholder('Tìm theo tên hoặc gõ mã')
  await expect(search).toBeVisible()
  async function add() {
    await search.fill(name.normalize('NFD').replace(/\p{M}/gu, ''))
    await page.getByRole('button').filter({ hasText: name }).first().click({ timeout: 5000 })
    for (let i = 1; i < 8; i++) await page.getByLabel('Thêm một ' + name).click()
    await expect(page.getByLabel('Số lượng 8', { exact: true })).toBeVisible()
  }
  return { add, headers, productId: product.id }
}

test('Offline E01 E02 E08 cached catalog supports cash during network loss and syncs F1', async ({ page, context }) => {
  test.setTimeout(60000)
  const f = await till(page)
  await expect(page.getByText(/giá cập nhật|danh mục đã tải|sẵn sàng bán ngoại tuyến/i).first()).toBeVisible()
  try {
    await context.setOffline(true)
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)
    await f.add()
    await expect(page.getByRole('button', { name: /Chuyển khoản/ }).first()).toBeDisabled()
    const cash = page.getByRole('button', { name: /Thu tiền mặt và lưu trên máy/i })
    await expect(cash).toBeDisabled()
    await page.getByRole('checkbox', { name: /kiểm tra hạn/i }).check()
    await page.getByRole('group', { name: 'Tiền khách đưa' }).getByRole('button', { name: /100[.,]000/ }).click()
    await expect(page.getByText('Thối', { exact: true }).locator('..')).toContainText(/20[.,]000/)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect((await cash.boundingBox())!.height).toBeGreaterThanOrEqual(48)
      expect(await cash.evaluate(button => {
        const box = button.getBoundingClientRect()
        const text = document.createRange()
        text.selectNodeContents(button)
        const label = text.getBoundingClientRect()
        return label.top >= box.top && label.bottom <= box.bottom && label.left >= box.left && label.right <= box.right
      }), 'cash label fits at ' + width).toBe(true)
    }
    await cash.click()
    await expect(page.getByText(/Đã lưu trên máy/i).first()).toBeVisible()
    const synced = page.waitForResponse(r => r.url().endsWith('/api/sales/offline') && r.request().method() === 'POST')
    await context.setOffline(false)
    const res = await synced
    expect(res.status()).toBe(201)
    const saved = (await res.json()).dataResponse
    expect(saved).toMatchObject({ isOffline: true, total: 80000, change: 20000, status: 'paid', grossProfit: 16000 })
    const stocks = (await (await page.request.get('/api/products/' + f.productId, { headers: f.headers })).json()).dataResponse.stocks
    const at = (id: number) => stocks.find((s: { locationId: number }) => s.locationId === id)?.qty ?? 0
    expect([at(1), at(2)]).toEqual([0, 7])
  } finally { await context.setOffline(false) }
})

test('Offline E02 actual disconnection blocks transfer while retaining an existing cart', async ({ page, context }) => {
  test.setTimeout(45000)
  const f = await till(page)
  await f.add()
  const transfer = page.getByRole('button', { name: 'Chuyển khoản', exact: true })
  await expect(transfer).toBeEnabled()
  try {
    await context.setOffline(true)
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)
    await expect(page.getByLabel('Số lượng 8', { exact: true })).toBeVisible()
    await expect(transfer).toBeDisabled()
  } finally { await context.setOffline(false) }
})

test('Offline E04 lost POST response after commit must not invite a second collection', async ({ page }) => {
  test.setTimeout(45000)
  const f = await till(page)
  await f.add()
  let saleId = ''
  let posts = 0
  await page.route('**/api/sales', async route => {
    if (route.request().method() !== 'POST') return route.continue()
    posts++
    const response = await route.fetch()
    expect(response.status()).toBe(201)
    saleId = (await response.json()).dataResponse.id
    await route.abort('failed')
  })
  await page.getByRole('button', { name: 'Xong · Tiền mặt' }).click()
  await expect.poll(() => saleId).not.toBe('')
  const saved = await page.request.get('/api/sales/' + saleId, { headers: f.headers })
  expect((await saved.json()).dataResponse.total).toBe(80000)
  await expect(page.getByText(/Chưa rõ kết quả|Đã bán|Đã ghi nhận/i).first()).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: /thử lại/i })).toHaveCount(0)
  expect(posts).toBe(1)
})

import { chromium, expect, test, type Page, type Request, type Response } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { v7 } from 'uuid'
import type { StockMoveResponse } from '../src/api/inventory'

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

test('Realtime E05 keyboard and checkout at 200 percent browser zoom', async ({ baseURL }, info) => {
  test.setTimeout(60000)
  // Chromium exposes native tab zoom to extensions. Use a disposable profile
  // and a test-only extension with no host permissions.
  const dir = info.outputPath('zoom')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'FoMart E05', version: '1.0', background: { service_worker: 'zoom.js' },
  }))
  await writeFile(join(dir, 'zoom.js'), 'chrome.runtime.onInstalled.addListener(() => {})')
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', baseURL, viewport: { width: 1440, height: 1000 },
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
  })
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
    const page = context.pages()[0]
    await page.route('**/api/hubs/changes/**', route => route.abort())
    await open(page, true)
    const refresh = page.getByRole('button', { name: 'Làm mới dữ liệu' })
    await expect(refresh).toBeVisible()
    const zoom = await worker.evaluate(`chrome.tabs.query({active:true}).then(async ([tab]) => {
      await chrome.tabs.setZoom(tab.id, 2)
      return chrome.tabs.getZoom(tab.id)
    })`)
    expect(zoom).toBe(2)
    await expect.poll(() => page.evaluate(() => [innerWidth, devicePixelRatio])).toEqual([720, 2])
    const warning = page.getByRole('status').filter({ hasText: 'Đang kết nối lại' })
    await expect(warning).toHaveCount(1)
    expect(await warning.ariaSnapshot()).toContain('Dữ liệu có thể chưa cập nhật')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    for (const name of ['Làm mới dữ liệu', 'Xong · Tiền mặt', 'Chuyển khoản']) {
      const button = page.getByRole('button', { name, exact: true })
      await expect(button).toBeInViewport({ ratio: 1 })
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(48)
      expect(await button.evaluate(el => {
        const r = el.getBoundingClientRect()
        return [r.left + 16, r.x + r.width / 2, r.right - 16].every(x =>
          el.contains(document.elementFromPoint(x, r.y + r.height / 2)))
      }), name).toBe(true)
    }
    if (!process.env.CI) await page.screenshot({ path: info.outputPath('zoom-200.png') })
    await refresh.focus()
    await page.keyboard.press('Tab')
    await expect(refresh).not.toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(refresh).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(refresh).toBeFocused()
    const read = page.waitForResponse(r => r.url().includes('/api/sales?') && r.status() === 200)
    await page.keyboard.press('Enter')
    await read
    await expect(refresh).toBeFocused()
    await expect(warning).toHaveCount(1)
  } finally {
    await context.close()
  }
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
  async function ledger(): Promise<StockMoveResponse[]> {
    const result = await owner.request.get('/api/stock/moves?productId=' + milk.id + '&pageSize=30', { headers })
    expect(result.status()).toBe(200)
    return (await result.json()).dataResponse.items
  }
  return { headers, post, unitId, checkStock, ledger, productId: milk.id, url: '/ton-kho/' + milk.id }
}

async function addToCart(page: Page, name: string, count: number) {
  await page.getByPlaceholder('Tìm theo tên hoặc gõ mã').fill(name)
  await page.getByRole('button').filter({ hasText: name }).first().click()
  for (let i = 1; i < count; i++) await page.getByLabel('Thêm một ' + name).click()
  await expect(page.getByLabel('Số lượng ' + count, { exact: true })).toBeVisible()
}

// Observe the receiving till only. Record request order without logging hub URLs or headers.
function observeChange(tab: Page, matches: (url: URL) => boolean) {
  const polls: { at: number, body: Promise<string> }[] = []
  const reads: { at: number, request: Request }[] = []
  let sequence = 0
  function response(r: Response) {
    if (r.request().method() === 'GET' && r.status() === 200 && new URL(r.url()).pathname === '/api/hubs/changes') {
      polls.push({ at: ++sequence, body: r.text().catch(() => '') })
    }
  }
  function request(r: Request) {
    if (r.method() === 'GET' && matches(new URL(r.url()))) reads.push({ at: ++sequence, request: r })
  }
  tab.on('response', response)
  tab.on('request', request)
  return async (stock: boolean) => {
    tab.off('response', response)
    tab.off('request', request)
    const events = []
    for (const poll of polls) {
      for (const frame of (await poll.body).split('\x1e').filter(Boolean)) {
        const message = JSON.parse(frame)
        if (message.target === 'DataChanged') events.push({ at: poll.at, flags: message.arguments })
      }
    }
    expect(events.map(e => e.flags)).toEqual([[{ stock, sales: true }]])
    const after = reads.filter(r => r.at > events[0].at)
    expect(after.length).toBeGreaterThan(0)
    const result = await after.at(-1)!.request.response()
    expect(result?.status()).toBe(200)
    return (await result!.json()).dataResponse
  }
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
    const pendingRead = observeChange(page, u => u.pathname === '/api/sales' && u.searchParams.get('status') === 'pending_payment')
    const created = seller.waitForResponse(r => r.url().endsWith('/api/sales') && r.request().method() === 'POST')
    await seller.getByRole('button', { name: 'Chuyển khoản', exact: true }).click()
    const sale = (await (await created).json()).dataResponse
    expect(sale.total).toBe(80000)
    const row = page.getByRole('listitem').filter({ hasText: sale.code })
    await expect(row).toBeVisible({ timeout: 3000 })
    expect((await pendingRead(false)).items.map((item: { id: string }) => item.id)).toContain(sale.id)
    await expect(input).toBeFocused()
    await f.checkStock(3, 12)
    await seller.getByRole('link', { name: 'Xem hóa đơn' }).click()
    await expect(seller.getByText('Chờ chuyển khoản', { exact: true })).toBeVisible()
    const refreshed = observeChange(owner, u => u.pathname === '/api/stock/moves' && u.searchParams.get('productId') === String(f.productId))
    const detail = (u: URL) => u.pathname === '/api/sales/' + sale.id
    const paidRead = observeChange(seller, detail)
    await row.getByRole('button', { name: 'Đã nhận tiền' }).click()
    await Promise.all([
      expect(seller.getByText('Đã thanh toán', { exact: true })).toBeVisible({ timeout: 3000 }),
      expect(owner.getByText('7 hộp', { exact: true }).first()).toBeVisible({ timeout: 3000 }),
      expect(row).toHaveCount(0, { timeout: 3000 }),
    ])
    await f.checkStock(0, 7)
    const movements = (rows: StockMoveResponse[]) => rows
      .filter(m => m.docType !== 'receipt')
      .map(m => [m.docType, m.locationId, m.lotNo, m.qtyChange].join('/')).sort()
    const paid = ['sale/1/K/-3', 'sale/1/W/-5', 'transfer_out/2/W/-5', 'transfer_in/1/W/5']
    expect(movements((await refreshed(true)).items)).toEqual([...paid].sort())
    expect((await paidRead(true)).status).toBe('paid')
    await owner.goto('/hoa-don/' + sale.id)
    await owner.getByRole('button', { name: 'Hủy hóa đơn', exact: true }).click()
    await owner.getByPlaceholder('Bán nhầm, trùng hóa đơn…').fill('Bán nhầm tại quầy B')
    const cancelledRead = observeChange(seller, detail)
    await owner.getByRole('button', { name: 'Xác nhận hủy hóa đơn' }).click()
    await expect(seller.getByText('Đã hủy', { exact: true })).toBeVisible({ timeout: 3000 })
    expect((await cancelledRead(true)).status).toBe('cancelled')
    await f.checkStock(8, 7)
    expect(movements(await f.ledger())).toEqual([...paid, 'sale_cancel/1/K/3', 'sale_cancel/1/W/5'].sort())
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

test('Realtime A08 five sessions catch up after two sales and ten transfers', async ({ page, browser, baseURL }) => {
  test.setTimeout(90000)
  const f = await fixture(page, 'Sữa năm quầy')
  const tabs = [page]
  const auth = [f.headers]
  try {
    for (let i = 1; i < 5; i++) {
      const phone = i === 1 ? '0900000002' : '090110008' + (i + 1)
      if (i > 1) await f.post('users', { phone, name: 'Máy ' + i, role: 'staff', pin: '1234' })
      const tab = await browser.newPage({ baseURL })
      tabs.push(tab)
      auth.push(await open(tab, true, phone))
    }
    const counters = tabs.map(() => ({ product: 0, lots: 0, moves: 0 }))
    await Promise.all(tabs.map(async (tab, i) => {
      await tab.goto(f.url)
      await expect(tab.locator('[data-sync="online"]')).toHaveCount(1)
      const region = tab.getByRole('region', { name: 'Theo vị trí' })
      for (const qty of [3, 12]) await expect(region.getByText(qty + ' hộp', { exact: true })).toBeVisible()
      tab.on('request', req => {
        if (req.method() !== 'GET') return
        const url = new URL(req.url())
        if (url.pathname === '/api/products/' + f.productId) counters[i].product++
        if (url.searchParams.get('productId') !== String(f.productId)) return
        if (url.pathname === '/api/stock') counters[i].lots++
        if (url.pathname === '/api/stock/moves') counters[i].moves++
      })
    }))
    const start = performance.now()
    for (const qty of [1, 2]) {
      const sale = await tabs[qty].request.post('/api/sales', { headers: auth[qty], data: {
        id: v7(), paymentMethod: 'cash', lines: [{ unitId: f.unitId, qty }],
      } })
      expect(sale.status()).toBe(201)
    }
    const codes = new Set<string>()
    let lastWrite = 0
    for (let i = 0; i < 10; i++) {
      const response = await page.request.post('/api/transfers', { headers: f.headers, data: {
        requestId: crypto.randomUUID(), fromLocationId: 2, toLocationId: 1, lines: [{ unitId: f.unitId, qty: 1 }],
      } })
      lastWrite = performance.now()
      expect(response.status()).toBe(201)
      codes.add((await response.json()).dataResponse.code)
    }
    expect(codes.size).toBe(10)
    const elapsed = await Promise.all(tabs.map(async tab => {
      const region = tab.getByRole('region', { name: 'Theo vị trí' })
      await expect(region.getByRole('listitem').filter({ hasText: 'Kệ bán' })).toContainText('10 hộp', { timeout: 3000 })
      await expect(region.getByText('2 hộp', { exact: true })).toBeVisible()
      return Math.ceil(performance.now() - lastWrite)
    }))
    const duration = Math.ceil(performance.now() - start)
    console.log('Realtime A08 ' + JSON.stringify({ elapsed, duration, counters }))
    expect(Math.max(...elapsed)).toBeLessThanOrEqual(3000)
    expect(duration).toBeLessThan(30000)
    for (const counter of counters) expect(counter.product).toBeGreaterThan(0)
    await Promise.all(tabs.slice(1).map(tab => tab.close()))
    await f.checkStock(10, 2)
    const ledger = await f.ledger()
    for (const code of codes) {
      const pair = ledger.filter(m => m.docCode === code).map(m => [m.docType, m.locationId, m.qtyChange].join('/'))
      expect(pair.sort()).toEqual(['transfer_in/1/1', 'transfer_out/2/-1'])
    }
  } finally {
    await Promise.all(tabs.slice(1).filter(tab => !tab.isClosed()).map(tab => tab.close()))
  }
})

test('Realtime E04 incoming sales cannot prolong a one-minute idle session or expose its cart', async ({ page, browser, baseURL }) => {
  test.setTimeout(125000)
  const owner = await browser.newPage({ baseURL })
  const path = '/api/stores/settings'
  try {
    const f = await fixture(owner, 'Sữa tự khóa')
    const snack = 'Bánh tự khóa'
    await f.post('products', { name: snack, units: [
      { name: 'gói', isBase: true, factor: 1, salePrice: 5000, isDefaultPurchase: true },
    ] })
    const readSettings = async (headers: typeof f.headers) => (await (await owner.request.get(path, { headers })).json()).dataResponse
    const original = await readSettings(f.headers)
    expect((await owner.request.put(path, { headers: f.headers, data: { ...original, idleLockMinutes: 1 } })).status()).toBe(200)
    try {
      const headers = await open(page, true)
      await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
      await addToCart(page, snack, 2)
      // Allow the trailing activity request from the last click to complete.
      await new Promise(resolve => setTimeout(resolve, 3000))
      const timing = async () => (await (await page.request.get('/api/auth/session', { headers })).json()).dataResponse
      const baseline = await timing()
      expect(baseline.idleLockMinutes).toBe(1)
      const deadline = performance.now() + Date.parse(baseline.idleExpiresAt) - Date.parse(baseline.serverNow)
      let renewals = 0
      page.on('request', req => { if (req.url().endsWith('/api/auth/activity')) renewals++ })
      for (let i = 0; i < 5; i++) {
        const id = v7()
        const pending = await f.post('sales', { id, paymentMethod: 'transfer', lines: [{ unitId: f.unitId, qty: 1 }] })
        const code = page.getByText(pending.code, { exact: true })
        await expect(code).toBeVisible({ timeout: 3000 })
        await new Promise(resolve => setTimeout(resolve, 4500))
        await f.post('sales/' + id + '/cancel', { reason: 'E04' })
        await expect(code).toHaveCount(0, { timeout: 3000 })
        expect((await timing()).idleExpiresAt).toBe(baseline.idleExpiresAt)
        await new Promise(resolve => setTimeout(resolve, 4500))
      }
      await expect(page.getByRole('dialog')).toContainText('Sắp khóa')
      await page.waitForURL(/dang-nhap/, { timeout: 18000 })
      const deviation = Math.round(performance.now() - deadline)
      console.log('Realtime E04 ' + JSON.stringify({ deviation, renewals }))
      expect(Math.abs(deviation)).toBeLessThan(3000)
      expect(renewals).toBe(0)
      await expect.poll(async () => (await page.request.get('/api/auth/session', { headers })).status()).toBe(401)
      await page.getByLabel('Số điện thoại', { exact: true }).fill('0900000001')
      await page.locator('input[type=password]').fill('Test@123')
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
      await expect(page.getByText('Giỏ trống')).toBeVisible()
      await expect(page.getByText(snack)).toHaveCount(0)
    } finally {
      const headers = await open(owner, false)
      const current = await readSettings(headers)
      expect((await owner.request.put(path, { headers, data: { ...current, idleLockMinutes: original.idleLockMinutes } })).status()).toBe(200)
    }
  } finally {
    await owner.close()
  }
})

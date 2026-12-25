import { addToCart, fixture, open, zoom200, zoomContext } from './till-fixture'
import { test, expect, type APIRequestContext, type Page, type Worker } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { v7 } from 'uuid'

const payment = { bankBin: '970436', accountNo: '001234567890', accountName: 'TEST' }
async function notify(api: APIRequestContext, id: number, content: string, transferAmount = 80000) {
  const timestamp = Math.floor(Date.now() / 1000)
  const data = JSON.stringify({ id, content, transferAmount, transferType: 'in', gateway: 'Vietcombank',
    accountNumber: payment.accountNo, transactionDate: new Date(Date.now() + 25200000).toISOString().slice(0, 19).replace('T', ' ') })
  const hash = createHmac('sha256', 'FoMart-only-testcontainer-signing-secret').update(timestamp + '.' + data).digest('hex')
  const deliver = async () => {
    const response = await api.post('/api/payments/sepay/webhook', { data, headers: {
      'Content-Type': 'application/json', 'X-SePay-Timestamp': String(timestamp), 'X-SePay-Signature': 'sha256=' + hash,
    } })
    expect(response.status()).toBe(200)
    expect((await response.json()).success).toBe(true)
  }
  await deliver()
  return deliver
}

test.use({ trace: 'off', video: 'off', screenshot: 'off' })
test('SePay E01 E02 E03 E04 E06 signed notifications, reconciliation and small screens', async ({ baseURL }, info) => {
  test.setTimeout(60000)
  const context = await zoomContext(baseURL, info)
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
    const page = context.pages()[0]
    await reconciliation(page, worker)
  } finally { await context.close() }
})

async function reconciliation(page: Page, worker: Worker) {
  const api = page.request
  const marker = (await (await api.get('/api/stores')).json()).dataResponse.name
  expect(marker).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(marker).toBe(process.env.FOMART_E2E_STORE)
  const login = await api.post('/api/auth/login', { data: { phone: '0900000001', password: 'Test@123' } })
  const session = (await login.json()).dataResponse
  const headers = { Authorization: 'Bearer ' + session.accessToken }
  const path = '/api/stores/settings'
  const read = async () => (await (await api.get(path, { headers })).json()).dataResponse
  const original = await read()
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), session)
  const sale = async () => {
    const result = await api.post('/api/sales', { headers, data: { id: v7(), paymentMethod: 'transfer',
      lines: [{ name: 'SePay test', qty: 1, unitPrice: 80000 }] } })
    expect(result.status()).toBe(201)
    return (await result.json()).dataResponse
  }
  try {
    expect((await api.put(path, { headers, data: { ...original, payment } })).status()).toBe(200)
    await page.goto('/cai-dat/cua-hang')
    await page.getByRole('checkbox', { name: /SePay/ }).check({ timeout: 5000 })
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    await expect(page.getByText('Đã lưu thay đổi.')).toBeVisible()
    await page.goto('/')
    await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
    const first = await sale()
    await expect(page.getByText(first.code, { exact: true })).toBeVisible()
    await notify(api, 901001, first.code)
    await expect(page.getByText(new RegExp(first.code + '.*đã nhận', 'i'))).toBeVisible({ timeout: 3000 })
    const second = await sale()
    await notify(api, 901002, second.code, 65000)
    await expect(page.getByText(/Thiếu 15[.,]000/).first()).toBeVisible()
    await api.post('/api/sales/' + second.id + '/cancel', { headers, data: { reason: 'E03' } })
    const third = await sale()
    const repeat = await notify(api, 901003, 'CK')
    await page.goto('/doi-soat')
    const choose = page.getByRole('button', { name: 'Chọn hóa đơn' }).first()
    await expect(choose).toBeVisible()
    await zoom200(page, worker)
    await choose.press('Enter')
    const dialog = page.getByRole('dialog', { name: /Gán giao dịch #901003/ })
    await expect(dialog).toBeVisible()
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Mã hóa đơn')).toBeFocused()
    if (!process.env.CI) await page.screenshot({ path: test.info().outputPath('sepay-dialog-200.png') })
    await page.keyboard.press('Escape')
    await expect(choose).toBeFocused()
    await choose.press('Enter')
    await expect(dialog).toBeVisible()
    await expect(page.getByLabel('Mã hóa đơn')).toBeEditable()
    await page.getByLabel('Mã hóa đơn').fill(third.code)
    await page.getByLabel('Lý do').fill('Đã đối chiếu')
    await page.getByRole('button', { name: 'Xác nhận gán' }).click()
    await expect(page.getByText(/Đã gán giao dịch/)).toBeVisible()
    await repeat()
    const list = (await (await api.get('/api/payments', { headers })).json()).dataResponse.items
    const assigned = list.filter((p: { id: string }) => p.id === '901003')
    expect(assigned).toHaveLength(1)
    expect(assigned[0]).toMatchObject({ code: third.code, status: 'matched', source: 'assignment', conflict: false })
    await worker.evaluate('chrome.tabs.query({active:true}).then(([tab]) => chrome.tabs.setZoom(tab.id, 1))')
    await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBe(1)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      if (!process.env.CI) await page.screenshot({ path: test.info().outputPath('sepay-' + width + '.png'), fullPage: true })
    }
  } finally {
    const current = await read()
    if (current.sePayEnabled) await api.put(path, { headers, data: { ...current, sePayEnabled: false } })
    expect((await api.put(path, { headers, data: { ...original, version: (await read()).version } })).status()).toBe(200)
  }
}

test('SePay E02 E05 three tills settle once and reconcile after network loss', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(90000)
  const owner = await browser.newPage({ baseURL })
  const seller = await browser.newPage({ baseURL })
  try {
    const name = 'Sữa Ba Máy SePay'
    const f = await fixture(owner, name)
    const phone = '0901100094'
    await f.post('users', { phone, name: 'Máy SePay B', role: 'staff', pin: '1234' })
    const path = '/api/stores/settings'
    const headers = f.headers
    const read = async () => (await (await owner.request.get(path, { headers })).json()).dataResponse
    const original = await read()
    const save = async (data: unknown) => {
      expect((await owner.request.put(path, { headers, data })).status()).toBe(200)
    }
    await save({ ...original, payment })
    await save({ ...await read(), sePayEnabled: true })
    const ids: string[] = []
    try {
      await owner.goto(f.url)
      await expect(owner.getByText('15 hộp', { exact: true }).first()).toBeVisible()
      await open(page, true)
      await open(seller, true, phone)
      for (const tab of [page, seller, owner]) await expect(tab.locator('[data-sync="online"]')).toHaveCount(1)
      await addToCart(page, name, 2)
      const input = page.getByPlaceholder('Tìm theo tên hoặc gõ mã')
      await input.focus()
      await addToCart(seller, name, 8)
      const created = seller.waitForResponse(r => r.url().endsWith('/api/sales') && r.request().method() === 'POST')
      await seller.getByRole('button', { name: 'Chuyển khoản', exact: true }).click()
      const sale = (await (await created).json()).dataResponse
      ids.push(sale.id)
      expect(sale.total).toBe(80000)
      const row = page.getByRole('listitem').filter({ hasText: sale.code })
      await expect(row).toBeVisible({ timeout: 3000 })
      await f.checkStock(3, 12)
      const repeat = await notify(owner.request, 901004, sale.code)
      await Promise.all([
        expect(row).toHaveCount(0, { timeout: 3000 }),
        expect(seller.getByText(new RegExp('Đã bán ' + sale.code))).toBeVisible({ timeout: 3000 }),
        expect(page.getByText(new RegExp(sale.code + ' đã nhận 80[.,]000'))).toBeVisible({ timeout: 3000 }),
        expect(owner.getByText('7 hộp', { exact: true }).first()).toBeVisible({ timeout: 3000 }),
      ])
      await expect(input).toBeFocused()
      await expect(page.getByLabel('Số lượng 2', { exact: true })).toBeVisible()
      await repeat()
      await f.checkStock(0, 7)
      const moves = (await f.ledger()).filter(m => m.docType !== 'receipt')
      expect(moves.map(m => [m.docType, m.locationId, m.lotNo, m.qtyChange].join('/')).sort()).toEqual([
        'sale/1/K/-3', 'sale/1/W/-5', 'transfer_in/1/W/5', 'transfer_out/2/W/-5',
      ])
      const missed = await f.post('sales', { id: v7(), paymentMethod: 'transfer',
        lines: [{ name: 'Mất mạng SePay', qty: 1, unitPrice: 80000 }] })
      ids.push(missed.id)
      const waiting = page.getByRole('listitem').filter({ hasText: missed.code })
      await expect(waiting).toBeVisible()
      await context.setOffline(true)
      await expect(page.getByRole('button', { name: 'Làm mới dữ liệu' })).toBeVisible()
      await notify(owner.request, 901005, missed.code)
      await expect(seller.getByText(new RegExp(missed.code + ' đã nhận'))).toBeVisible({ timeout: 3000 })
      await expect(waiting).toBeVisible()
      const refreshed = page.waitForResponse(r => r.url().endsWith('/api/payments/updates') && r.ok(), { timeout: 15000 })
      await context.setOffline(false)
      const updates = (await (await refreshed).json()).dataResponse
      expect(updates).toContainEqual(expect.objectContaining({ saleId: missed.id, status: 'matched' }))
      await expect(page.locator('[data-sync="online"]')).toHaveCount(1, { timeout: 15000 })
      await expect(waiting).toHaveCount(0)
      await expect(page.getByLabel('Số lượng 2', { exact: true })).toBeVisible()
      const baseline = page.waitForResponse(r => r.url().endsWith('/api/payments/updates') && r.ok())
      await page.reload()
      await baseline
      await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
      await expect(page.getByText(new RegExp(missed.code + ' đã nhận'))).toHaveCount(0)
      const ownerReads: string[] = []
      page.on('request', r => {
        if (new URL(r.url()).pathname === '/api/payments') ownerReads.push(r.method())
      })
      await page.goto('/doi-soat')
      await expect(page.getByText(/Chỉ chủ tiệm/)).toBeVisible()
      expect(ownerReads).toEqual([])
    } finally {
      for (const id of ids) {
        const sale = (await (await owner.request.get('/api/sales/' + id, { headers })).json()).dataResponse
        if (sale.status === 'pending_payment') await f.post('sales/' + id + '/cancel', { reason: 'E02 cleanup' })
      }
      await save({ ...await read(), sePayEnabled: false })
      await save({ ...original, version: (await read()).version })
    }
  } finally {
    await context.setOffline(false)
    await Promise.all([owner.close(), seller.close()])
  }
})

import { test, expect } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { v7 } from 'uuid'

test.use({ trace: 'off', video: 'off', screenshot: 'off' })
test('SePay E01 E02 E03 E04 E06 signed notifications, reconciliation and small screens', async ({ page }) => {
  test.setTimeout(60000)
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
  const payment = { bankBin: '970436', accountNo: '001234567890', accountName: 'TEST' }
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), session)
  const sale = async () => {
    const result = await api.post('/api/sales', { headers, data: { id: v7(), paymentMethod: 'transfer',
      lines: [{ name: 'SePay test', qty: 1, unitPrice: 80000 }] } })
    expect(result.status()).toBe(201)
    return (await result.json()).dataResponse
  }
  async function notify(id: number, content: string, transferAmount = 80000) {
    const timestamp = Math.floor(Date.now() / 1000)
    const data = JSON.stringify({ id, content, transferAmount, transferType: 'in', gateway: 'Vietcombank',
      accountNumber: payment.accountNo, transactionDate: new Date(Date.now() + 25200000).toISOString().slice(0, 19).replace('T', ' ') })
    const hash = createHmac('sha256', 'FoMart-only-testcontainer-signing-secret').update(timestamp + '.' + data).digest('hex')
    const response = await api.post('/api/payments/sepay/webhook', { data, headers: {
      'Content-Type': 'application/json', 'X-SePay-Timestamp': String(timestamp), 'X-SePay-Signature': 'sha256=' + hash,
    } })
    expect(response.status()).toBe(200)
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
    await notify(901001, first.code)
    await expect(page.getByText(new RegExp(first.code + '.*đã nhận', 'i'))).toBeVisible({ timeout: 3000 })
    const second = await sale()
    await notify(901002, second.code, 65000)
    await expect(page.getByText(/Thiếu 15[.,]000/).first()).toBeVisible()
    await api.post('/api/sales/' + second.id + '/cancel', { headers, data: { reason: 'E03' } })
    const third = await sale()
    await notify(901003, 'CK')
    await page.goto('/doi-soat')
    await page.getByRole('button', { name: 'Chọn hóa đơn' }).first().click()
    await page.getByLabel('Mã hóa đơn').fill(third.code)
    await page.getByLabel('Lý do').fill('Đã đối chiếu')
    await page.getByRole('button', { name: 'Xác nhận gán' }).click()
    await expect(page.getByText(/Đã gán giao dịch/)).toBeVisible()
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  } finally {
    const current = await read()
    if (current.sePayEnabled) await api.put(path, { headers, data: { ...current, sePayEnabled: false } })
    expect((await api.put(path, { headers, data: { ...original, version: (await read()).version } })).status()).toBe(200)
  }
})

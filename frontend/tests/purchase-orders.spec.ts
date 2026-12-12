import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Only opt in against the disposable host. Verify the proxy target before login or writes.
test.skip(process.env.FOMART_PO_REVIEW !== '1', 'Requires ServePurchaseOrders and the isolated Vite proxy')
test.use({ trace: 'off', screenshot: 'off', video: 'off' })
const api = '/api/purchase-orders'
const ui = '/dat-hang/goi-y'

async function openFixture(page: Page) {
  const info = JSON.parse(readFileSync('../TestResults/purchase-order-host.json', 'utf8'))
  expect(info.ApiUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
  expect(process.env.FOMART_TEST_API_URL).toBe(info.ApiUrl)
  expect(info.Store).toMatch(/^PO-test-[0-9a-f]{32}$/)
  const store = await page.request.get('/api/stores')
  expect((await store.json()).dataResponse.name).toBe(info.Store)
  const login = await page.request.post('/api/auth/login', { data: { phone: '0900000001', password: 'Test@123' } })
  expect(login.ok()).toBe(true)
  const session = (await login.json()).dataResponse
  const headers = { Authorization: 'Bearer ' + session.accessToken }
  await page.addInitScript(auth => {
    if (location.hostname === '127.0.0.1') {
      localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { knownUsers: [], session: auth } }))
    }
  }, session)
  const read = async (path: string) => {
    const res = await page.request.get(path, { headers })
    expect(res.status()).toBe(200)
    return (await res.json()).dataResponse
  }
  await page.goto(ui)
  await expect(page.getByRole('heading', { name: 'Gợi ý đặt hàng' })).toBeVisible()
  return { info, read, headers }
}

async function confirmOrder(page: Page) {
  await page.getByRole('button', { name: 'Xem lại' }).click()
  const pending = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === api)
  await page.getByRole('button', { name: 'Xác nhận đặt hàng' }).click()
  const res = await pending
  expect(res.status()).toBe(201)
  const data = (await res.json()).dataResponse
  await expect(page).toHaveURL(new RegExp('/dat-hang/' + data.id + '$'))
  await expect(page.getByText(data.code, { exact: true })).toBeVisible()
  return data
}

test('U23 F1 real order, reload, unchanged stock and saved message', async ({ page }) => {
  const { read, info } = await openFixture(page)
  const stock = async () => Promise.all([info.Orange, info.Noodles].map(async id => {
    const product = await read('/api/products/' + id)
    return product.stocks.reduce((sum: number, s: { qty: number }) => sum + s.qty, 0)
  }))
  expect(await stock()).toEqual([3, 50])
  await page.getByRole('checkbox', { name: /Nước cam/ }).check()
  await page.getByRole('checkbox', { name: /Sữa tươi/ }).check()
  await page.getByRole('button', { name: /^Lập phiếu/ }).click()
  await page.getByLabel(/Số lượng.*Nước cam/i).fill('4')
  await page.getByRole('button', { name: /Bỏ.*Sữa tươi/ }).click()
  await page.getByRole('searchbox').fill('Mì gà')
  await page.getByRole('button', { name: /Mì gà/ }).click()
  await page.getByLabel(/Số lượng.*Mì gà/i).fill('2')
  await page.getByLabel(/Ghi chú nội bộ/).fill('Gọi trước khi giao')
  const order = await confirmOrder(page)
  expect(order.supplierId).toBe(info.An)
  expect(order.lines.map((line: { baseQty: number }) => line.baseQty)).toEqual([24, 60])
  expect(order.message).toBe('Đặt hàng An – ' + order.code + '\n1. Nước cam – 4 lốc (6 lon/lốc)\n2. Mì gà – 2 thùng (30 gói/thùng)')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sao chép tin nhắn' })).toBeVisible()
  expect((await read(api + '/' + order.id)).message).toBe(order.message)
  expect(await stock()).toEqual([3, 50])
  expect(await read('/api/stock/ledger-check')).toEqual([])
})

test('U24 F2 order with no default supplier and direct receipt', async ({ page }) => {
  const { info, read, headers } = await openFixture(page)
  await page.getByRole('checkbox', { name: /Trà xanh/ }).check()
  await page.getByRole('button', { name: /^Lập phiếu/ }).click()
  await page.getByLabel(/Nhà cung cấp/i).selectOption(String(info.Binh))
  await page.getByRole('searchbox').fill('Nước cam')
  await page.getByRole('button', { name: /Nước cam.*4 lon/ }).click()
  await page.getByLabel(/Số lượng.*Nước cam/i).fill('1')
  const order = await confirmOrder(page)
  expect(order.supplierId).toBe(info.Binh)
  expect(order.lines.map((line: { baseQty: number }) => line.baseQty)).toEqual([3, 4])
  expect((await read('/api/products/' + info.Tea)).defaultSupplierId).toBeNull()
  const receipt = await page.request.post('/api/goods-receipts', { headers,
    data: { locationId: 1, lines: [{ unitId: order.lines[1].unitId, qty: 1, unitPrice: 2000 }] } })
  expect(receipt.status()).toBe(201)
  const id = (await receipt.json()).dataResponse.id
  const complete = await page.request.post('/api/goods-receipts/' + id + '/complete', { headers, data: { confirmExpiryWarning: true } })
  expect(complete.ok()).toBe(true)
  const after = await read(api + '/' + order.id)
  expect(after.status).toBe('ordered')
  expect(after.lines.map((line: { receivedQty: number }) => line.receivedQty)).toEqual([0, 0])
  expect(await read('/api/stock/ledger-check')).toEqual([])
})

for (const width of [320, 390, 768, 1024, 1440]) {
  test('U21/U22 keyboard and horizontal overflow at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await openFixture(page)
    const box = page.getByRole('checkbox', { name: /Nước cam/ })
    await box.focus()
    await page.keyboard.press('Space')
    await expect(box).toBeChecked()
    await page.getByRole('button', { name: /^Lập phiếu/ }).press('Enter')
    await expect(page.getByLabel(/Số lượng.*Nước cam/i)).toHaveValue('3')
    await page.getByRole('button', { name: 'Xem lại' }).press('Enter')
    await expect(page.getByRole('button', { name: 'Xác nhận đặt hàng' })).toBeVisible()
    expect(await page.locator('body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  })
}

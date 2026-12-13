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

test('U14 mixed units on a linked draft, review, complete and reverse', async ({ page }) => {
  const { info, read, headers } = await openFixture(page)
  const post = async (path: string, data: unknown) => {
    const res = await page.request.post(path, { data, headers })
    expect(res.ok()).toBe(true)
    return (await res.json()).dataResponse
  }
  const product = await read('/api/products/' + info.Orange)
  const unit = (factor: number) => product.units.find((u: { factor: number }) => u.factor === factor).id
  const order = await post(api, { requestId: crypto.randomUUID(), supplierId: info.An,
    lines: [{ productId: info.Orange, unitId: unit(6), factor: 6, qty: 4 }] })
  const receipts = '/api/goods-receipts'
  const draft = await post(receipts, { purchaseOrderId: order.id, lines: [
    { unitId: unit(6), qty: 2, unitPrice: 31000 }, { unitId: unit(1), qty: 3, unitPrice: 5000 },
  ] })
  await page.goto('/nhap-hang/' + draft.id)
  await page.getByRole('button', { name: /Xem lại trước khi nhập/ }).click()
  await expect(page.getByText(/Thiếu 9 lon/i).first()).toBeVisible()
  const pending = page.waitForResponse(r => r.url().endsWith('/complete'))
  await page.getByRole('button', { name: 'Hoàn tất', exact: true }).click()
  expect((await pending).status()).toBe(200)
  expect((await read(api + '/' + order.id)).lines[0].receivedBaseQty).toBe(15)
  await post(receipts + '/' + draft.id + '/cancel', { reason: 'Test UC04' })
  expect((await read(api + '/' + order.id)).status).toBe('ordered')
  expect(await read('/api/stock/ledger-check')).toEqual([])
})

for (const width of [320,390,768,1024,1440]) {
  test('U12 order picker at ' + width, async ({page}) => {
    await page.setViewportSize({width,height:844})
    await openFixture(page)
    await page.goto('/nhap-hang')
    await page.getByRole('button',{name:/Theo phiếu đặt/}).press('Enter')
    await expect(page.getByRole('button',{name:/Tạo nháp/})).toBeVisible()
    expect(await page.locator('body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  })
}

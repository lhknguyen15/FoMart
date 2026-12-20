import { test, expect, type Page } from '@playwright/test'

// Runs against its own SQL container. No QR, account or session artifacts.
test.use({ trace: 'off', screenshot: 'off', video: 'off' })
const path = '/cai-dat/cua-hang'
const api = '/api/stores/settings'
const marker = process.env.FOMART_E2E_STORE!
const save = (p: Page) => p.getByRole('button', { name: 'Lưu thay đổi' })
async function open(p: Page, route = path, staff = false) {
  expect(marker).toMatch(/^E2E-[a-f0-9]{32}$/)
  const store = (await (await p.request.get('/api/stores')).json()).dataResponse
  expect([marker, marker + ' mới']).toContain(store.name)
  const login = await p.request.post(staff ? '/api/auth/login-pin' : '/api/auth/login', {
    data: staff ? { phone: '0900000002', pin: '1234' } : { phone: '0900000001', password: 'Test@123' },
  })
  expect(login.status()).toBe(200)
  await p.goto('/dang-nhap')
  await p.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), (await login.json()).dataResponse)
  await p.goto(route)
  if (route === path && !staff) await expect(save(p)).toBeVisible()
}
async function submit(p: Page, confirm = false) {
  const result = p.waitForResponse(r => r.url().endsWith(api) && r.request().method() === 'PUT')
  await save(p).click()
  if (confirm) await p.getByRole('button', { name: 'Xác nhận lưu' }).click()
  expect((await result).status()).toBe(200)
  await expect(p.getByText('Đã lưu thay đổi.')).toBeVisible()
}

test('Store-E01 public name after logout', async ({ page }) => {
  await open(page)
  await page.getByLabel('Tên cửa hàng').fill(marker + ' mới')
  await submit(page)
  await page.reload()
  await expect(page.getByLabel('Tên cửa hàng')).toHaveValue(marker + ' mới')
  await page.getByRole('button', { name: /Đăng xuất/ }).click()
  await expect(page).toHaveURL(/dang-nhap/)
  await expect(page.getByText(marker + ' mới', { exact: true })).toBeVisible()
  expect(Object.keys((await (await page.request.get('/api/stores')).json()).dataResponse).sort())
    .toEqual(['address','hasBankAccount','name','phone'])
})

test('Store-E02 reopen a pending transfer with new beneficiary and then disable', async ({ page, browser }) => {
  test.setTimeout(60_000)
  await open(page)
  const staff = await browser.newPage()
  try {
    await open(staff, '/hoa-don/' + process.env.FOMART_PENDING_ID, true)
    const qr = staff.getByRole('img', { name: /Mã VietQR/ })
    const toggle = staff.getByRole('button', { name: 'Mã QR' })
    await expect(qr).toBeVisible()
    await toggle.click()
    await page.getByLabel('BIN ngân hàng').fill('970415')
    await page.getByLabel('Số tài khoản').fill('0000000001')
    await page.getByLabel('Tên người nhận').fill('TIEM THU NGHIEM')
    await submit(page,true)
    await toggle.click()
    await expect(staff.getByText('0000000001', { exact: true })).toBeVisible()
    const code = (await qr.getAttribute('aria-label'))!.split(' ').pop()!
    const decoded = await qr.evaluate(async svg => {
      const url = '/src/lib/barcodeDetector.ts'
      const { ZxingWasm } = await import(url)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 800
      const img = new Image()
      const clone = svg.cloneNode(true) as SVGElement
      clone.setAttribute('width','800')
      clone.setAttribute('height','800')
      img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
      await img.decode()
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0,0,800,800)
      ctx.drawImage(img,0,0)
      const found = await new ZxingWasm({ formats: ['qr_code'] }).detect(canvas)
      return found[0]?.rawValue as string
    })
    expect(decoded).toContain('000697041501100000000001')
    expect(decoded).toContain('540537000')
    expect(decoded).toContain(code)
    await toggle.click()
    await page.getByLabel('Bật VietQR').uncheck()
    await submit(page,true)
    await toggle.click()
    await expect(staff.getByText(/chưa nhập tài khoản/i)).toBeVisible()
    await expect(qr).toHaveCount(0)
  } finally { await staff.close() }
})

test('Store-E03 expiry and reorder', async ({ page }) => {
  await open(page)
  await page.getByLabel('Số ngày cảnh báo').fill('8')
  await page.getByLabel('Số ngày dự trữ').fill('10')
  await submit(page)
  await page.goto('/han-dung')
  await expect(page.getByText('3 lô', { exact: true })).toBeVisible()
  await page.goto('/dat-hang/goi-y')
  await expect(page.getByText('3 lốc', { exact: true }).filter({ visible: true })).toBeVisible()
})

test('Store-E04 staff permission changes', async ({ page, browser }) => {
  await open(page)
  const staff = await browser.newPage()
  try {
    await open(staff, path, true)
    await expect(staff.getByRole('alert')).toContainText('chủ tiệm')
    for (const enabled of [true,false]) {
      await page.getByLabel('Cho nhân viên xem giá nhập').setChecked(enabled)
      await submit(page,enabled)
      const fresh = staff.waitForResponse(r => r.url().endsWith('/api/goods-receipts/' + process.env.FOMART_RECEIPT_ID))
      await staff.goto('/nhap-hang/' + process.env.FOMART_RECEIPT_ID)
      expect((await (await fresh).json()).dataResponse.pricesHidden).toBe(!enabled)
      await expect(staff.getByText(/30.000đ\//)).toHaveCount(enabled ? 1 : 0)
    }
    await staff.goto('/bao-cao/lai-gop')
    await expect(staff.getByRole('alert')).toContainText('chủ tiệm')
  } finally { await staff.close() }
})

test('Store-E05 no stale overwrite', async ({ page, browser }) => {
  await open(page)
  const second = await browser.newPage()
  try {
    await open(second)
    await second.getByLabel('Địa chỉ').fill('Hai')
    await page.getByLabel('Địa chỉ').fill('Một')
    await submit(page)
    await save(second).click()
    await expect(second.getByRole('alert')).toContainText(/thay đổi/)
    await second.getByRole('button', { name: 'Tải lại' }).click()
    await expect(second.getByLabel('Địa chỉ')).toHaveValue('Một')
  } finally { await second.close() }
})

for (const width of [320,390,768,1024,1440]) {
  test('Store-E06 navigate, edit and discard at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await open(page, '/tong-quan')
    const link = page.getByRole('link', { name: 'Cửa hàng', exact: true }).first()
    await expect(link).toBeVisible()
    await link.press('Enter')
    const field = page.getByLabel('Tên cửa hàng')
    await expect(field).toBeVisible()
    const old = await field.inputValue()
    await field.fill('Chưa lưu')
    await page.getByRole('button', { name: 'Hủy thay đổi' }).press('Enter')
    await expect(field).toHaveValue(old)
    for (const name of ['Bán hàng', 'Hóa đơn', 'Nhập hàng', 'Tồn kho']) {
      await expect(page.getByRole('link', { name, exact: true })).toBeInViewport({ ratio: 0.99 })
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect((await save(page).boundingBox())!.height).toBeGreaterThanOrEqual(48)
  })
}

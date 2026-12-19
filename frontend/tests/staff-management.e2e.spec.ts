import { test, expect, type Page } from '@playwright/test'

test.use({ trace: 'off', video: 'off', screenshot: 'off' })
const path = '/cai-dat/nhan-vien'
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' })
const manage = (p: Page, phone: string) => button(p, new RegExp('Quản lý.*' + phone))
async function verify(p: Page) {
  const store = process.env.FOMART_E2E_STORE
  expect(store).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect((await (await p.request.get('/api/stores')).json()).dataResponse.name).toBe(store)
}
async function login(p: Page, phone = '0900000001', pin?: string) {
  await verify(p)
  await p.goto(pin ? '/hoa-don' : path)
  await p.getByLabel('Số điện thoại', { exact: true }).fill(phone)
  if (pin) await p.getByText('PIN', { exact: true }).click()
  await p.locator('input[type=password]').fill(pin ?? 'Test@123')
  await button(p, 'Đăng nhập').click()
  await expect(p).toHaveURL(new RegExp((pin ? '/hoa-don' : path) + '$'))
  if (!pin) await expect(button(p, /Thêm nhân viên/)).toBeVisible()
}
async function seed(p: Page, phone: string, name = 'An') {
  await verify(p)
  const res = await p.request.post('/api/users', {
    headers: { Authorization: 'Bearer ' + process.env.FOMART_TEST_OWNER_TOKEN },
    data: { name, phone, role: 'staff', pin: '0042' },
  })
  expect(res.status()).toBe(201)
}
async function lock(p: Page, phone: string) {
  await manage(p, phone).click()
  await button(p, 'Khóa tài khoản').click()
  await button(p, 'Xác nhận khóa').click()
  await expect(button(p, new RegExp('Mở khóa.*' + phone))).toBeVisible()
}

test('E01 create and switch shift with leading zeros', async ({ page, browser }) => {
  const phone = '0901100004'
  await login(page)
  await button(page, /Thêm nhân viên/).click()
  await page.getByLabel('Họ tên').fill('Đào')
  await page.getByLabel('Số điện thoại', { exact: true }).fill(phone)
  await page.getByLabel('PIN', { exact: true }).fill('001234')
  await page.getByLabel('Nhập lại PIN').fill('001234')
  await button(page, 'Tạo').click()
  await expect(manage(page, phone)).toBeVisible()
  await page.reload()
  await expect(manage(page, phone)).toBeVisible()
  const other = await browser.newPage()
  try {
    await login(other, phone, '001234')
    await button(other, /Đăng xuất Đào/).click()
    await button(other, /Đào.*0004/).click()
    await other.keyboard.type('001234')
    await other.keyboard.press('Enter')
    await expect(other).not.toHaveURL(/dang-nhap/)
    await other.goto(path)
    await expect(other.getByRole('alert')).toContainText('chủ tiệm')
    await button(page, /Đăng xuất/).click()
    await button(page, 'Đăng nhập bằng số điện thoại').click()
    await page.getByLabel('Số điện thoại', { exact: true }).fill(phone)
    await page.getByText('PIN', { exact: true }).click()
    await page.locator('input[type=password]').fill('001234')
    await button(page, 'Đăng nhập').click()
    await expect(page).not.toHaveURL(/dang-nhap/)
    await page.goto(path)
    await expect(page.getByRole('alert')).toContainText('chủ tiệm')
    await expect(manage(page, phone)).toHaveCount(0)
    await page.goto('/bao-cao/lai-gop')
    await expect(page.getByRole('alert')).toContainText('chủ tiệm')
  } finally { await other.close() }
})

for (const reset of [false, true]) {
  test(reset ? 'E03 reset PIN revokes active staff' : 'E02 lock both devices and unlock', async ({ page, browser }) => {
    const phone = reset ? '0901100023' : '0901100022'
    await seed(page, phone)
    const devices = [await browser.newPage(), await browser.newPage()]
    try {
      for (const p of devices) await login(p, phone, '0042')
      await login(page)
      if (reset) {
        await manage(page, phone).click()
        await button(page, 'Đặt lại PIN').click()
        await page.getByLabel('PIN', { exact: true }).fill('000056')
        await page.getByLabel('Nhập lại PIN').fill('000056')
        await button(page, 'Xác nhận đặt lại PIN').click()
        await expect(page.getByText('Đã đặt lại PIN.')).toBeVisible()
      } else await lock(page, phone)
      for (const p of devices) {
        await p.reload()
        await expect(p).toHaveURL(/dang-nhap/)
      }
      if (!reset) {
        await button(page, new RegExp('Mở khóa.*' + phone)).click()
        await button(page, 'Xác nhận mở khóa').click()
        await expect(manage(page, phone)).toBeVisible()
      }
      const p = devices[0]
      await button(p, /An.*00(22|23)/).click()
      if (reset) {
        await p.keyboard.type('0042')
        await p.keyboard.press('Enter')
        await expect(p.getByRole('alert')).toBeVisible()
      }
      await p.keyboard.type(reset ? '000056' : '0042')
      await p.keyboard.press('Enter')
      await expect(p).toHaveURL(/hoa-don/)
    } finally { for (const p of devices) await p.close() }
  })
}

test('E04 stale rename cannot unlock', async ({ page, browser }) => {
  const phone = '0901100024'
  await seed(page, phone)
  await login(page)
  const second = await browser.newPage()
  try {
    await login(second)
    await manage(second, phone).click()
    await second.getByLabel('Họ tên').fill('An Mai')
    await lock(page, phone)
    await button(second, 'Lưu tên').click()
    await expect(second.getByRole('alert')).toContainText(/thay đổi/)
    await second.reload()
    await expect(button(second, new RegExp('Mở khóa.*' + phone))).toBeVisible()
  } finally { await second.close() }
})

for (const width of [320, 390, 768, 1024, 1440]) {
  test('E05 navigation and keyboard at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const phone = '09011' + String(width).padStart(5, '0')
    await seed(page, phone, 'An')
    await login(page)
    const nav = page.getByRole('link', { name: 'Nhân viên', exact: true })
    await expect(nav).toBeVisible()
    await expect(nav).toBeInViewport({ ratio: 0.99 })
    await page.getByLabel('Tìm tên hoặc số điện thoại').fill(phone)
    await expect(manage(page, phone)).toBeVisible()
    await button(page, /Thêm nhân viên/).press('Enter')
    await expect(page.getByLabel('Họ tên')).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(button(page, /Thêm nhân viên/)).toBeFocused()
  })
}

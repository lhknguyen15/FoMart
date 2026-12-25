import { expect, test, type Page } from '@playwright/test'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })
const path = '/api/stores/settings'
async function login(page: Page, staff = false) {
  const store = (await (await page.request.get('/api/stores')).json()).dataResponse
  expect(store.name).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(store.name).toBe(process.env.FOMART_E2E_STORE)
  const response = await page.request.post(staff ? '/api/auth/login-pin' : '/api/auth/login', {
    data: staff ? { phone: '0900000002', pin: '1234' } : { phone: '0900000001', password: 'Test@123' },
  })
  expect(response.status()).toBe(200)
  return (await response.json()).dataResponse
}
async function open(page: Page, staff = false) {
  const session = await login(page, staff)
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), session)
  await page.goto(staff ? '/hoa-don' : '/cai-dat/cua-hang')
  return session
}
test('Idle E01 E02 E04 real timeout across tabs, independent session survives', async ({ page, context }) => {
  test.setTimeout(130000)
  await open(page)
  const field = page.getByLabel('Tự khóa sau (phút)')
  await expect(field).toHaveValue('15')
  await field.fill('1')
  try {
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    await expect(page.getByText('Đã lưu thay đổi.')).toBeVisible()
    await page.reload()
    await expect(field).toHaveValue('1')
    const session = await open(page, true)
    const second = await context.newPage()
    await second.goto('/hoa-don')
    await expect(second.getByRole('button', { name: /Đăng xuất/ })).toBeVisible()
    await expect(page.getByRole('dialog')).toContainText('Sắp khóa', { timeout: 40000 })
    const other = await login(page,true)
    await context.setOffline(true)
    for (const tab of [page, second]) await expect(tab).toHaveURL(/dang-nhap/, { timeout: 40000 })
    await context.setOffline(false)
    for (const [token, status] of [[session.accessToken,401],[other.accessToken,200]]) {
      const result = await page.request.get('/api/auth/session', { headers: { Authorization: 'Bearer ' + token } })
      expect(result.status()).toBe(status)
    }
    await page.reload()
    await expect(page).toHaveURL(/dang-nhap/)
  } finally {
    await context.setOffline(false)
    const headers = { Authorization: 'Bearer ' + (await login(page)).accessToken }
    const current = (await (await page.request.get(path,{ headers })).json()).dataResponse
    expect((await page.request.put(path,{ headers, data: { ...current, idleLockMinutes: 15 } })).status()).toBe(200)
  }
})

test('Idle E03 wrong PIN and another cashier cannot access the old cart', async ({ page }) => {
  await page.clock.install()
  const session = await open(page,true)
  const key = 'fomart-cart:' + session.user.id
  const saleId = '019c2222-1000-7000-9000-000000000046'
  await page.evaluate(({ key, saleId }) => {
    const lines = [12000,13000].map((unitPrice,i) => ({
      unitPrice, key: 'm'+i, productName: 'Idle item '+i, unitId: null, unitName: null, qty: 2-i,
    }))
    localStorage.setItem(key, JSON.stringify({ version: 1, state: { saleId, lines } }))
  }, { key, saleId })
  await page.goto('/')
  const cart = page.getByRole('list', { name: 'Giỏ hàng' })
  await expect(cart).toContainText('Idle item 0')
  await page.clock.fastForward(905000)
  await expect(page).toHaveURL(/dang-nhap/)
  const phone = page.getByLabel('Số điện thoại', { exact: true })
  const secret = page.locator('input[type=password]')
  const submit = page.getByRole('button', { name: 'Đăng nhập', exact: true })
  await phone.fill('0900000002')
  await page.getByText('PIN', { exact: true }).click()
  await secret.fill('9876')
  const refused = page.waitForResponse(r => r.url().endsWith('/api/auth/login-pin'))
  await submit.click()
  expect((await refused).status()).toBe(401)
  await expect(cart).toHaveCount(0)
  await page.reload()
  await phone.fill('0900000001')
  await secret.fill('Test@123')
  await submit.click()
  await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible()
  await expect(page.getByText('Idle item 0')).toHaveCount(0)
  await page.getByRole('button', { name: /Đăng xuất/ }).click()
  await page.getByRole('button', { name: 'Đăng nhập bằng số điện thoại' }).click()
  await phone.fill('0900000002')
  await page.getByText('PIN', { exact: true }).click()
  await secret.fill('1234')
  await submit.click()
  await expect(cart).toContainText('Idle item 1')
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state, key)
  expect(saved.saleId).toBe(saleId)
  expect(saved.lines.reduce((sum: number, l: {qty:number,unitPrice:number}) => sum+l.qty*l.unitPrice,0)).toBe(37000)
})

test('Idle E05 staff disabled during warning cannot resume', async ({ page }) => {
  const owner = await login(page)
  const headers = { Authorization: 'Bearer ' + owner.accessToken }
  const phone = '0901100098'
  const name = 'Idle Staff'
  const pin = '0042'
  expect((await page.request.post('/api/users', {
    headers, data: { phone, name, role: 'staff', pin },
  })).status()).toBe(201)
  await page.clock.install()
  await page.goto('/hoa-don')
  await page.getByLabel('Số điện thoại', { exact: true }).fill(phone)
  await page.getByText('PIN', { exact: true }).click()
  await page.locator('input[type=password]').fill(pin)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible()
  await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
  // Advancing the clock also schedules the sales refresh. Finish it before
  // revocation so the resume action itself must be rejected by the API.
  const refresh = page.waitForRequest(r => r.url().includes('/api/sales?'))
  await page.clock.fastForward(875000)
  const resume = page.getByRole('button', { name: 'Tiếp tục làm việc' })
  await expect(resume).toBeVisible()
  expect((await (await refresh).response())?.status()).toBe(200)
  const users = (await (await page.request.get('/api/users?includeInactive=true', { headers })).json()).dataResponse
  const staff = users.find((u: { phone:string }) => u.phone === phone)
  expect((await page.request.put('/api/users/' + staff.id, {
    headers, data: { name, version: staff.version, isActive: false },
  })).status()).toBe(200)
  const denied = page.waitForResponse(r => r.url().endsWith('/api/auth/activity') && r.request().method() === 'POST')
  await resume.click()
  expect((await denied).status()).toBe(401)
  await expect(page).toHaveURL(/dang-nhap/)
  expect((await page.request.post('/api/auth/login-pin', { data: { phone, pin } })).status()).toBe(401)
})

for (const width of [320,390,768,1024,1440]) {
  test('Idle E06 keyboard lock at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await page.clock.install()
    await open(page)
    await expect(page.getByLabel('Tự khóa sau (phút)')).toBeVisible()
    await page.clock.fastForward(875000)
    const lock = page.getByRole('button', { name: 'Khóa ngay' })
    await expect(lock).toBeVisible()
    expect((await lock.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await lock.press('Enter')
    await expect(page).toHaveURL(/dang-nhap/)
    await expect(page.getByText(/Đã khóa do không hoạt động/)).toBeVisible()
  })
}

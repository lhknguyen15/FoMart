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

import { test, expect, type Page } from '@playwright/test'

// Fixtures độc lập với code lãi gộp; số liệu đã khóa trước implementation.
const totals = { revenue: 61000, paidCount: 7, lineCount: 7, knownRevenue: 41000, unknownRevenue: 20000, unknownLineCount: 2, isComplete: false, knownCost: 33000, knownProfit: 8000, cost: null, profit: null }
const complete = { revenue: 1000, paidCount: 1, lineCount: 1, knownRevenue: 1000, unknownRevenue: 0, unknownLineCount: 0, isComplete: true, knownCost: 0, knownProfit: 1000, cost: 0, profit: 1000 }
const fixture = { from: '2026-11-29', to: '2026-11-30', updatedAt: '2026-12-01T03:00:00Z', summary: totals,
  products: [{ kind: 'product', id: 1, name: 'Sản phẩm kiểm thử', totals }], categories: [{ kind: 'uncategorized', id: null, name: 'Chưa phân nhóm', totals }, { kind: 'undeclared', id: null, name: 'Hàng chưa khai báo', totals: { ...totals, revenue: 5000 } }],
  productAdjustment: { cost: 0, profit: 0 }, categoryAdjustment: { cost: 0, profit: 0 } }
const url = '/bao-cao/lai-gop?from=2026-11-29&to=2026-11-30'
function envelope(data: unknown) { return { dataResponse: data, message: 'Test', statusCode: 200, timestamp: '2026-12-01T03:00:00Z' } }
async function login(page: Page, role = 'owner', real = false) {
  await page.addInitScript(({ role, token }) => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { knownUsers: [], session: { accessToken: token, accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: 'Kiểm thử', role, phone: '0900000001' } } } })), { role, token: real ? process.env.FOMART_TEST_OWNER_TOKEN! : 'fixture-token' })
  if (!real) {
    await page.route('**/api/auth/{session,activity}', route => route.fulfill({ json: envelope({
      serverNow: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 900000).toISOString(), idleLockMinutes: 15,
    }) }))
    await page.route('**/api/stores', route => route.fulfill({ json: envelope({ name: 'Tiệm test' }) }))
    await page.route('**/api/stores/settings', route => route.fulfill({ json: envelope({ name: 'Tiệm test' }) }))
    await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope(fixture) }))
    await page.route('**/api/locations', route => route.fulfill({ json: envelope([]) }))
  }
}
test('UI-01 staff cannot load report or see menu', async ({ page }) => {
  await login(page, 'staff'); let calls = 0; page.on('request', r => { if (r.url().includes('/api/reports/gross-profit')) calls++ })
  await page.goto(url); await expect(page.getByRole('alert')).toContainText('chủ tiệm'); expect(calls).toBe(0)
})
test('UI-02/04/05 default and draft/preset are consistent', async ({ page }) => {
  await login(page); await page.goto('/bao-cao/lai-gop'); await expect(page.getByRole('heading', { name: 'Lãi gộp', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Tháng này', exact: true }).click(); const applied = await page.getByLabel('Từ ngày', { exact: true }).inputValue()
  await page.getByLabel('Từ ngày', { exact: true }).fill('2020-01-01'); await page.getByRole('button', { name: 'Tháng này', exact: true }).click()
  await expect(page.getByLabel('Từ ngày', { exact: true })).toHaveValue(applied)
})
test('UI-03/06 invalid date blocks requests, URL can recover', async ({ page }) => {
  await login(page); await page.goto('/bao-cao/lai-gop?from=bad&to=2026-11-30'); await expect(page.getByRole('alert')).toContainText('hợp lệ')
  await page.getByLabel('Từ ngày', { exact: true }).fill('2026-11-29'); await page.getByRole('button', { name: 'Xem báo cáo' }).click(); await expect(page).toHaveURL(/from=2026-11-29/)
})
test('UI-07 F1 never presents partial profit as full profit', async ({ page }) => {
  await login(page); await page.goto(url)
  await expect(page.getByTestId('full-profit')).toHaveText('Chưa xác định đầy đủ')
  await expect(page.getByTestId('known-profit')).toHaveText('8.000đ')
  await expect(page.getByTestId('unknown-revenue')).toContainText('20.000đ')
})
test('UI-08 zero cost is known; zero revenue with NULL is unknown', async ({ page }) => {
  await login(page); await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope({ ...fixture, summary: complete }) }))
  await page.goto(url); await expect(page.getByTestId('full-profit')).toHaveText('1.000đ')
  await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope({ ...fixture, summary: { ...totals, unknownRevenue: 0, unknownLineCount: 1 } }) }))
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click(); await expect(page.getByTestId('full-profit')).toHaveText('Chưa xác định đầy đủ')
})
test('UI-09 category buckets; UI-17 rounding adjustment', async ({ page }) => {
  await login(page); await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope({ ...fixture, categoryAdjustment: { cost: -1, profit: 1 } }) }))
  await page.goto(url); await page.getByRole('button', { name: 'Theo nhóm hàng', exact: true }).click()
  await expect(page.getByText('Chưa phân nhóm', { exact: true }).filter({ visible: true })).toBeVisible(); await expect(page.getByText('Hàng chưa khai báo', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByTestId('rounding')).toContainText('-1đ'); await expect(page.getByTestId('rounding')).toContainText('1đ')
})
test('UI-10 loss and long names remain readable', async ({ page }) => {
  await login(page); const loss = { ...complete, revenue: 10000, knownRevenue: 10000, knownCost: 12000, knownProfit: -2000, cost: 12000, profit: -2000 }
  await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope({ ...fixture, summary: loss, products: [{ kind: 'product', id: 1, name: 'Sản phẩm tên dài '.repeat(12), totals: loss }] }) }))
  await page.goto(url); await expect(page.getByTestId('full-profit')).toHaveText('-2.000đ')
})
test('UI-11 old delayed response cannot replace new range', async ({ page }) => {
  await login(page); await page.route('**/api/reports/gross-profit?**', async route => {
    const old = new URL(route.request().url()).searchParams.get('from') === '2026-11-29'
    if (old) await new Promise(resolve => setTimeout(resolve, 600))
    await route.fulfill({ json: envelope({ ...fixture, from: old ? '2026-11-29' : '2026-11-28', summary: old ? totals : complete }) }).catch(() => {})
  }); await page.goto(url); await page.getByLabel('Từ ngày', { exact: true }).fill('2026-11-28'); await page.getByRole('button', { name: 'Xem báo cáo' }).click()
  await expect(page.getByTestId('full-profit')).toHaveText('1.000đ'); await page.waitForTimeout(800); await expect(page.getByTestId('full-profit')).toHaveText('1.000đ')
})
test('UI-12 error and retry; UI-13 empty; UI-14 live status', async ({ page }) => {
  await login(page); await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ status: 400, json: { ...envelope(null), message: 'Lỗi kiểm thử', statusCode: 400 } }))
  await page.goto(url); await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible()
  await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope({ ...fixture, products: [], categories: [], summary: { ...complete, revenue: 0, knownRevenue: 0, knownCost: 0, knownProfit: 0, cost: 0, profit: 0, paidCount: 0, lineCount: 0 } }) }))
  await page.getByRole('button', { name: 'Thử lại' }).click(); await expect(page.getByText('Không có hóa đơn', { exact: false })).toBeVisible()
  await expect(page.getByRole('status').first()).toContainText('Đã tải')
})
test('UI-15 thirty rows per page; range resets paging', async ({ page }) => {
  await login(page); await page.route('**/api/reports/gross-profit?**', route => route.fulfill({ json: envelope({ ...fixture, products: Array.from({ length: 61 }, (_, i) => ({ kind: 'product', id: i, name: `Nhóm ${i}`, totals: complete })) }) }))
  await page.goto(url); await expect(page.getByRole('cell', { name: 'Nhóm 30', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Trang sau' }).click(); await expect(page.getByText('Nhóm 30', { exact: true }).filter({ visible: true })).toBeVisible()
  await page.getByRole('button', { name: '7 ngày qua', exact: true }).click(); await expect(page.getByRole('button', { name: 'Trang trước' })).toBeDisabled()
})
for (const [width, height] of [[320,800],[390,844],[768,1024],[1024,768],[1440,900]]) {
  test(`UI-18/19/20 viewport ${width} screenshot and keyboard`, async ({ page }, info) => {
    await page.setViewportSize({ width, height }); await login(page); await page.goto(url); await expect(page.getByTestId('full-profit')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const box = await page.getByRole('button', { name: 'Xem báo cáo' }).boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(48)
    await page.getByLabel('Từ ngày', { exact: true }).focus(); await expect(page.getByLabel('Từ ngày', { exact: true })).toBeFocused()
    await page.keyboard.press('Tab'); await page.screenshot({ path: info.outputPath(`gross-profit-${width}.png`), fullPage: true })
  })
}
test('E2E real SQL/API: F1 and revenue agree, refresh and grouping', async ({ page }) => {
  test.skip(!process.env.FOMART_TEST_API_URL, 'Run via dotnet Browser category with Testcontainers')
  await login(page, 'owner', true); await page.goto(url)
  await expect(page.getByTestId('full-profit')).toHaveText('Chưa xác định đầy đủ'); await expect(page.getByTestId('known-profit')).toHaveText('8.000đ')
  await page.getByRole('button', { name: 'Theo nhóm hàng', exact: true }).click(); await expect(page.getByText('Đồ uống', { exact: true }).filter({ visible: true })).toBeVisible()
  const response = await page.request.get(`${process.env.FOMART_TEST_API_URL}/api/reports/revenue?from=2026-11-29&to=2026-11-30`, { headers: { Authorization: `Bearer ${process.env.FOMART_TEST_OWNER_TOKEN}` } })
  expect((await response.json()).dataResponse.summary.revenue).toBe(61000)
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click(); await expect(page.getByTestId('known-profit')).toHaveText('8.000đ')
})

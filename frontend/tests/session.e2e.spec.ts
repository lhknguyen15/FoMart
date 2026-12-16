import { expect, test } from '@playwright/test'

// Never record credentials or session tokens in browser artifacts.
test.use({ trace: 'off', screenshot: 'off', video: 'off' })

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`E2E-01 protected route, login and reload at ${width}`, async ({ page }) => {
    const store = process.env.FOMART_E2E_STORE
    expect(store).toMatch(/^E2E-[a-f0-9]{32}$/)
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/tong-quan')
    await expect(page).toHaveURL(/\/dang-nhap$/)
    // Confirm the store served through Vite before submitting any credentials.
    await expect(page.getByText(store!, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByLabel('Số điện thoại', { exact: true }).fill('0900000001')
    await page.locator('input[type=password]').fill('Test@123')
    const login = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/auth/login'))
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).press('Enter')
    expect((await login).status()).toBe(200)
    await expect(page).toHaveURL(/\/tong-quan$/)
    const overview = page.getByRole('heading', { name: 'Tổng quan', exact: true })
    await expect(overview).toBeVisible()
    await page.reload()
    await expect(overview).toBeVisible()
  })
}

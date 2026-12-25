import { chromium, expect, type Page, type TestInfo, type Worker } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { StockMoveResponse } from '../src/api/inventory'

export async function open(page: Page, staff: boolean, phone = '0900000002') {
  const store = (await (await page.request.get('/api/stores')).json()).dataResponse
  expect(store.name).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(store.name).toBe(process.env.FOMART_E2E_STORE)
  const response = await page.request.post(staff ? '/api/auth/login-pin' : '/api/auth/login', {
    data: staff ? { phone, pin: '1234' } : { phone: '0900000001', password: 'Test@123' },
  })
  expect(response.status()).toBe(200)
  const session = (await response.json()).dataResponse
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth', JSON.stringify({ version: 1, state: { session, knownUsers: [] } })), session)
  await page.goto('/')
  return { Authorization: 'Bearer ' + session.accessToken }
}

export async function fixture(owner: Page, name: string) {
  const headers = await open(owner, false)
  async function post(path: string, data: unknown) {
    const response = await owner.request.post('/api/' + path, { headers, data })
    expect(response.ok(), path).toBe(true)
    return (await response.json()).dataResponse
  }
  const milk = await post('products', { name, trackExpiry: true, units: [
    { name: 'hộp', isBase: true, factor: 1, salePrice: 10000, isDefaultPurchase: true },
  ] })
  const unitId = milk.units[0].id
  for (const [locationId, qty, lotNo, days] of [[1, 3, 'K', 5], [2, 12, 'W', 10]] as const) {
    const expiryDate = new Date(Date.now() + (24 * days + 7) * 3600000).toISOString().slice(0, 10)
    const receipt = await post('goods-receipts', { locationId, lines: [{ unitId, qty, lotNo, expiryDate, unitPrice: 8000 }] })
    await post('goods-receipts/' + receipt.id + '/complete', { confirmExpiryWarning: true })
  }
  async function checkStock(shelf: number, warehouse: number) {
    const result = await owner.request.get('/api/products/' + milk.id, { headers })
    const stocks = (await result.json()).dataResponse.stocks
    for (const [id, qty] of [[1, shelf], [2, warehouse]]) {
      expect(stocks.find((s: { locationId: number }) => s.locationId === id)?.qty ?? 0).toBe(qty)
    }
  }
  async function ledger(): Promise<StockMoveResponse[]> {
    const result = await owner.request.get('/api/stock/moves?productId=' + milk.id + '&pageSize=30', { headers })
    expect(result.status()).toBe(200)
    return (await result.json()).dataResponse.items
  }
  return { headers, post, unitId, checkStock, ledger, productId: milk.id, url: '/ton-kho/' + milk.id }
}

export async function addToCart(page: Page, name: string, count: number) {
  await page.getByPlaceholder('Tìm theo tên hoặc gõ mã').fill(name)
  await page.getByRole('button').filter({ hasText: name }).first().click()
  for (let i = 1; i < count; i++) await page.getByLabel('Thêm một ' + name).click()
  await expect(page.getByLabel('Số lượng ' + count, { exact: true })).toBeVisible()
}

export async function zoomContext(baseURL: string | undefined, info: TestInfo) {
  // Chromium exposes native tab zoom to extensions. Use a disposable profile
  // and a test-only extension with no host permissions.
  const dir = info.outputPath('zoom')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'FoMart E05', version: '1.0', background: { service_worker: 'zoom.js' },
  }))
  await writeFile(join(dir, 'zoom.js'), 'chrome.runtime.onInstalled.addListener(() => {})')
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', baseURL, viewport: { width: 1440, height: 1000 },
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
  })
  return context
}

export async function zoom200(page: Page, worker: Worker) {
  const zoom = await worker.evaluate(`chrome.tabs.query({active:true}).then(async ([tab]) => {
    await chrome.tabs.setZoom(tab.id, 2)
    return chrome.tabs.getZoom(tab.id)
  })`)
  expect(zoom).toBe(2)
  await expect.poll(() => page.evaluate(() => [innerWidth, devicePixelRatio])).toEqual([720, 2])
}

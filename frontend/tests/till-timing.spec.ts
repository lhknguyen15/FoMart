import { expect, test } from '@playwright/test'
import { open } from './till-fixture'

// Only selected by BrowserTests.MeasureTillBrowser on an isolated SQL Server.
for (const width of [360, 1280]) {
  test(`NFR-04 scan and cash timing at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width, height: 800 })
    const headers = await open(page, false)
    const offset = width === 360 ? 0 : 100
    const barcode = (index: number) => '88800000' + String(offset + index).padStart(5, '0')
    const lines = []
    for (let i = 1; i <= 20; i++) {
      const response = await page.request.get('/api/products/barcode/' + barcode(i), { headers })
      expect(response.ok()).toBe(true)
      const item = (await response.json()).dataResponse
      lines.push({ unitId: item.unitId, qty: 1, unitPrice: 6000 })
    }
    const receipt = await page.request.post('/api/goods-receipts', { headers, data: { locationId: 1, lines } })
    expect(receipt.status()).toBe(201)
    const id = (await receipt.json()).dataResponse.id
    const complete = await page.request.post('/api/goods-receipts/' + id + '/complete', { headers, data: {} })
    expect(complete.ok()).toBe(true)
    await expect(page.locator('[data-sync="online"]')).toHaveCount(1)
    await expect(page.getByText('Giỏ trống', { exact: true })).toBeVisible()
    await page.evaluate(() => {
      window.addEventListener('fomart-scan', () => performance.mark('scan'))
    })
    const scans: number[] = []
    const sales: number[] = []
    const codes = new Set<string>()
    for (let i = 0; i < 10; i++) {
      const size = i % 2 === 0 ? 1 : 3
      const start = await page.evaluate(() => performance.now())
      for (let j = 0; j < size; j++) {
        const index = scans.length + 1
        const elapsed = await page.evaluate(async ({ name, index, code }) => {
          // Avoid automation transport delays splitting the scanner's 50 ms key sequence.
          for (const key of [...code, 'Enter']) {
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
          }
          const marks = performance.getEntriesByName('scan')
          if (marks.length !== index) throw Error('Scanner did not deliver exactly one barcode')
          const began = marks[index - 1]!.startTime
          while (performance.now() - began < 5000) {
            await new Promise(requestAnimationFrame)
            const rows = document.querySelectorAll('[aria-label="Giỏ hàng"] > li')
            if ([...rows].some(row => row.querySelector('span')?.textContent === name && row.getClientRects().length)) {
              await new Promise(requestAnimationFrame)
              return performance.now() - began
            }
          }
          throw Error('Missing cart item ' + name)
        }, { name: 'LoadItem' + (offset + index), index, code: barcode(index) })
        scans.push(elapsed)
      }
      const saved = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/sales')
      await page.getByRole('button', { name: 'Xong · Tiền mặt' }).click()
      const response = await saved
      expect(response.status()).toBe(201)
      const sale = (await response.json()).dataResponse
      expect(sale.total).toBe(size * 10000)
      expect(sale.status).toBe('paid')
      codes.add(sale.code)
      await expect(page.getByText('Đã bán ' + sale.code, { exact: false })).toBeVisible()
      await expect(page.getByText('Giỏ trống', { exact: true })).toBeVisible()
      sales.push(await page.evaluate(() => performance.now()) - start)
    }
    expect(codes.size).toBe(10)
    const stats = (values: number[], threshold: number) => {
      const sorted = [...values].sort((a, b) => a - b)
      return { n: sorted.length, p95: Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1]!),
        max: Math.round(sorted.at(-1)!), overTarget: values.filter(ms => ms >= threshold).length }
    }
    console.log('TILL_TIMING ' + JSON.stringify({ width, scanMs: stats(scans, 300), cashMs: stats(sales, 5000) }))
  })
}

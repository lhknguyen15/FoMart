import { expect, test, type Page } from '@playwright/test'

test.use({ trace:'off', video:'off', screenshot:'off' })
async function open(page: Page) {
  const marker = (await (await page.request.get('/api/stores')).json()).dataResponse.name
  expect(marker).toMatch(/^E2E-[a-f0-9]{32}$/)
  expect(marker).toBe(process.env.FOMART_E2E_STORE)
  const login = await page.request.post('/api/auth/login-pin',{data:{phone:'0900000002',pin:'1234'}})
  expect(login.status()).toBe(200)
  await page.goto('/dang-nhap')
  await page.evaluate(session => localStorage.setItem('fomart-auth',JSON.stringify({version:1,state:{session,knownUsers:[]}})),(await login.json()).dataResponse)
  await page.goto('/ton-kho')
  await page.getByRole('link',{name:'Chuyển kho',exact:true}).first().click()
  await expect(page.getByRole('heading',{name:'Chuyển kho',exact:true})).toBeVisible()
}
test('Transfer E02 E04 staff posts once despite a dropped response', async ({page}) => {
  test.setTimeout(60000)
  await open(page)
  const headers = { Authorization:'Bearer '+process.env.FOMART_TEST_OWNER_TOKEN }
  async function add(url:string,data:unknown) {
    const res = await page.request.post('/api/'+url,{headers,data})
    expect(res.ok()).toBe(true)
    return (await res.json()).dataResponse
  }
  const product = await add('products',{name:'Sữa UC07',minShelfStock:12,units:[{name:'hộp',factor:1,salePrice:10000,isBase:true,isDefaultPurchase:true}]})
  const unitId = product.units[0].id
  for (const [locationId,qty] of [[1,3],[2,12]]) {
    const receipt = await add('goods-receipts',{locationId,lines:[{unitId,qty,unitPrice:8000}]})
    await add('goods-receipts/'+receipt.id+'/complete',{confirmExpiryWarning:true})
  }
  await page.reload()
  const row = page.getByRole('article').filter({hasText:'Sữa UC07'})
  await row.getByRole('button',{name:'Thêm 9 hộp'}).click()
  await page.getByLabel('Số lượng Sữa UC07 (hộp)').fill('7')
  await page.getByRole('button',{name:'Kiểm tra phiếu'}).click()
  let saved = ''
  await page.route('**/api/transfers',async route => {
    const response = await route.fetch()
    expect(response.status()).toBe(201)
    saved = (await response.json()).dataResponse.code
    await route.abort()
  },{times:1})
  await page.getByRole('button',{name:'Xác nhận chuyển'}).click()
  await page.getByRole('button',{name:'Gửi lại cùng phiếu'}).click()
  await expect(page.getByText(saved,{exact:true}).first()).toBeVisible()
  await page.reload()
  await expect(row.getByRole('button',{name:'Thêm 2 hộp'})).toBeVisible()
  const latest = (await (await page.request.get('/api/products/'+product.id,{headers})).json()).dataResponse
  expect(latest.stocks.find((s:{locationId:number}) => s.locationId===1).qty).toBe(10)
  expect(latest.stocks.find((s:{locationId:number}) => s.locationId===2).qty).toBe(5)
})
test('Transfer E03 E05 reject mixed shortage and trace automatic transfer after payment', async ({ page }) => {
  test.setTimeout(60000)
  await open(page)
  const headers = { Authorization: 'Bearer ' + process.env.FOMART_TEST_OWNER_TOKEN }
  async function post(path: string, data: unknown) {
    const response = await page.request.post('/api/' + path, { headers, data })
    expect(response.ok()).toBe(true)
    return (await response.json()).dataResponse
  }
  const barcode = '8931234567897'
  const product = await post('products', { name: 'Trà UC07', units: [
    { name: 'chai', barcode, factor: 1, salePrice: 10000, isBase: true, isDefaultPurchase: true },
  ] })
  const unitId = product.units[0].id
  const receipt = await post('goods-receipts', { locationId: 2, lines: [{ unitId, qty: 4, unitPrice: 8000 }] })
  await post('goods-receipts/' + receipt.id + '/complete', { confirmExpiryWarning: true })
  const search = page.getByPlaceholder('Tìm sản phẩm')
  await search.fill(barcode)
  await search.press('Enter')
  await expect(page.getByLabel('Số lượng Trà UC07 (chai)')).toHaveValue('1')
  await search.fill('GP A')
  await page.getByRole('button', { name: 'GP A', exact: true }).click()
  await page.getByLabel('Số lượng GP A (chai)').fill('99999')
  await page.getByRole('button', { name: 'Kiểm tra phiếu' }).click()
  await page.getByRole('button', { name: 'Xác nhận chuyển' }).click()
  await expect(page.getByText(/GP A cần 99999/)).toBeVisible()
  async function warehouseQty() {
    const result = await page.request.get('/api/products/' + product.id, { headers })
    return (await result.json()).dataResponse.stocks.find((s: { locationId: number }) => s.locationId === 2).qty
  }
  expect(await warehouseQty()).toBe(4)
  const id = '019c2222-1000-7000-9000-000000000047'
  const sale = await post('sales', { id, paymentMethod: 'transfer', lines: [{ unitId, qty: 3 }] })
  expect(await warehouseQty()).toBe(4)
  await post('sales/' + id + '/confirm-payment', {})
  expect(await warehouseQty()).toBe(1)
  await page.reload()
  await page.getByRole('button', { name: 'Lịch sử' }).click()
  const auto = page.locator('details').filter({ hasText: sale.code })
  await auto.locator('summary').filter({ hasText: 'Tự bù khi bán' }).click()
  await expect(auto.getByText('Trà UC07 · 3 chai')).toBeVisible()
  await expect(auto.getByRole('link', { name: sale.code })).toHaveAttribute('href', '/hoa-don/' + id)
})

for(const width of [320,390,768,1024,1440]) {
  test('Transfer E06 navigate and review at '+width,async ({page})=>{
    await page.setViewportSize({width,height:840})
    await open(page)
    await page.getByPlaceholder('Tìm sản phẩm').fill('GP A')
    await page.getByRole('button',{name:'GP A',exact:true}).click()
    await expect(page.getByLabel('Số lượng GP A (chai)')).toBeVisible()
    const review = page.getByRole('button',{name:'Kiểm tra phiếu'})
    expect((await review.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    await review.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  })
}

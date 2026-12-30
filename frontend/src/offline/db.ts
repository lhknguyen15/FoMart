import Dexie, { type Table } from 'dexie'
import type { CreateSaleRequest, SaleLineRequest } from '../api/sales'

export interface OfflineUnit {
  unitId: number
  productId: number
  productName: string
  unitName: string
  factor: number
  trackExpiry: boolean
  salePrice: number
  barcode: string | null
  quickButtonOrder?: number | null
}
export interface Catalog {
  generatedAt: string
  locationId: number
  items: OfflineUnit[]
}
export interface Snapshot extends CreateSaleRequest {
  locationId?: number
  lines: (SaleLineRequest & { expectedPrice?: number; expectedFactor?: number; checkedExpiry?: boolean })[]
}
export interface Receipt {
  id: string
  account: string
  savedAt: number
  total: number
  body: Snapshot
  labels?: string[]
  verifyOnly: boolean
  attempts: number
  next: number
  issue?: string
  lease?: { token: string; until: number }
}

class Store extends Dexie {
  catalog!: Table<Catalog, string>
  receipts!: Table<Receipt, string>
  constructor() {
    super('fomart-offline')
    this.version(1).stores({ catalog: '', receipts: 'id,account' })
  }
}
export const db = new Store()

export function remember(account: string, raw: Catalog) {
  const { generatedAt, locationId, items } = raw
  if (!locationId || !Number.isFinite(Date.parse(generatedAt)) || !Array.isArray(items)) throw Error('Invalid catalog')
  const safe = items.map(({ unitId, productId, productName, unitName, factor, trackExpiry, salePrice, barcode, quickButtonOrder }) => {
    if (!unitId || !productId || !productName || !unitName || !Number.isSafeInteger(factor) || factor < 1 ||
      !Number.isSafeInteger(salePrice) || salePrice < 0 || typeof trackExpiry !== 'boolean') throw Error('Invalid unit')
    if (quickButtonOrder != null && (!Number.isInteger(quickButtonOrder) || quickButtonOrder < 1 || factor !== 1))
      throw Error('Invalid quick button')
    return { unitId, productId, productName, unitName, factor, trackExpiry, salePrice, barcode, quickButtonOrder }
  })
  return db.transaction('rw', db.catalog, async () => {
    const previous = await db.catalog.get(account)
    if (!previous || Date.parse(previous.generatedAt) <= Date.parse(generatedAt))
      await db.catalog.put({ generatedAt, locationId, items: safe }, account)
  })
}

export function enqueue(account: string, body: Snapshot, total: number, verifyOnly = false, labels?: string[]) {
  return db.receipts.add({ id: body.id, account, body, labels, total, savedAt: Date.now(), verifyOnly, attempts: 0, next: 0 })
}

export function receipts(account: string) {
  return db.receipts.where('account').equals(account).sortBy('savedAt')
}

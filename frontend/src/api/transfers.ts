import { request } from './client'
import type { PagedResult } from './types'

export interface Suggestion {
  productId: number
  productName: string
  unitId: number
  unitName: string
  availableQty: number
  shelfQty: number
  minShelfStock: number
  suggestedQty: number
}

export interface TransferRequest {
  requestId: string
  fromLocationId: number
  toLocationId: number
  note: string | null
  lines: { unitId: number, qty: number }[]
}

export interface Transfer {
  id: number
  code: string
  fromLocation: string
  toLocation: string
  createdBy: string
  createdAt: string
  isAuto: boolean
  saleId: string | null
  saleCode: string | null
  note: string | null
  lines: {
    productId: number
    productName: string
    unitName: string
    baseQty: number
    lots: { lotId: number, expiryDate: string | null, qty: number }[]
  }[]
}

export async function suggestions(from: number, to: number, page: number, signal: AbortSignal) {
  const query = new URLSearchParams({ fromLocationId: String(from), toLocationId: String(to), page: String(page) })
  return (await request<PagedResult<Suggestion>>('/api/transfers/suggestions?' + query, { signal })).dataResponse
}

export async function transferHistory(location: string, auto: string, page: number, signal: AbortSignal) {
  const query = new URLSearchParams({ page: String(page) })
  if (location) query.set('locationId', location)
  if (auto) query.set('isAuto', auto)
  return (await request<PagedResult<Transfer>>('/api/transfers?' + query, { signal })).dataResponse
}

export async function createTransfer(body: TransferRequest) {
  return (await request<Transfer>('/api/transfers', { method: 'POST', body })).dataResponse
}

import { request } from './client'
import type { PagedResult } from './types'

export interface Payment {
  id: number
  code: string | null
  amount: number
  difference: number
  occurredAt: string
  status: string
  source: string
  version: string
  conflict: boolean
}

export type PaymentUpdate = Pick<Payment, 'code' | 'amount' | 'difference' | 'status' | 'source' | 'version'> & { saleId: string }

export async function getPayments(page: number, status: string, signal: AbortSignal) {
  return (await request<PagedResult<Payment>>('/api/payments?' + new URLSearchParams({ page: String(page), status }), { signal })).dataResponse
}
export async function getPaymentUpdates(signal: AbortSignal) {
  return (await request<PaymentUpdate[]>('/api/payments/updates', { signal })).dataResponse
}
export async function assignPayment(id: number, body: { code: string; version: string; reason: string }) {
  return request<boolean>('/api/payments/' + id + '/assign', { method: 'POST', body })
}

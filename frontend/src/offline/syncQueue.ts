import { request } from '../api/client'
import { getSale, type SaleResponse } from '../api/sales'
import { ApiError } from '../api/types'
import { db, receipts, type Receipt } from './db'

export function matches(row: Receipt, sale: SaleResponse, userId: number) {
  const { body, id, total } = row
  return (sale.shiftId ?? null) === (body.shiftId ?? null) && sale.id === id && sale.createdBy === userId && body.paymentMethod === sale.paymentMethod &&
    (row.verifyOnly || (sale.isOffline && sale.locationId === body.locationId)) &&
    sale.total === total && sale.cashGiven === (body.cashGiven ?? null) &&
    sale.lines.length === body.lines.length && body.lines.every((line, i) => {
      const saved = sale.lines[i]
      if (!saved) return false
      return saved.unitId === (line.unitId ?? null) && saved.qty === line.qty &&
        (line.unitId ? saved.unitPrice === line.expectedPrice && (!line.expectedFactor || saved.baseQty === line.qty * line.expectedFactor)
          : saved.name === line.name?.trim() && saved.unitPrice === line.unitPrice)
    })
}

export async function reconcile(account: string, userId: number, signal: AbortSignal, active: () => boolean,
  onSaved: (sale: SaleResponse) => void) {
  const run = async () => {
    for (const row of await receipts(account)) {
      if (row.issue) continue
      if (signal.aborted || !active() || !navigator.onLine || row.next > Date.now()) break
      // Also protect browsers without Web Locks. A closed tab cannot strand the receipt forever.
      const token = crypto.randomUUID()
      const claimed = await db.transaction('rw', db.receipts, async () => {
        const current = await db.receipts.get(row.id)
        const now = Date.now()
        if (!current || current.account !== account || current.issue || current.next > now ||
            (current.lease && current.lease.until > now)) return false
        await db.receipts.update(row.id, { lease: { token, until: now + 90000 } })
        return true
      })
      if (!claimed) break
      try {
        if (!active() || signal.aborted || !navigator.onLine) break
        // A lost online response is ambiguous. Look it up without automatically posting another sale.
        const sale = row.verifyOnly ? await getSale(row.id, signal) :
          (await request<SaleResponse>('/api/sales/offline', { method: 'POST', body: row.body, signal })).dataResponse
        if (!active() || signal.aborted) break
        if (!matches(row, sale, userId) || sale.status === 'cancelled') {
          await db.receipts.update(row.id, { issue: 'Hóa đơn đã hủy hoặc khác nội dung trên máy.' })
          continue
        }
        await db.receipts.delete(row.id)
        onSaved(sale)
      } catch (error) {
        if (!active() || signal.aborted) break
        if (!(error instanceof ApiError)) throw error
        if (error.status === 401 || error.status === 403) break
        if (error.status === 0 || error.status === 429 || error.status >= 500) {
          const delay = Math.max(error.retryAfterMs ?? 0, Math.min(60000, 2000 * 2 ** row.attempts))
          await db.receipts.update(row.id, { attempts: row.attempts + 1, next: Date.now() + delay })
          break
        }
        await db.receipts.update(row.id, { issue: error.message })
      } finally {
        await db.transaction('rw', db.receipts, async () => {
          if ((await db.receipts.get(row.id))?.lease?.token === token)
            await db.receipts.update(row.id, { lease: undefined })
        })
      }
    }
  }
  if (navigator.locks)
    await navigator.locks.request('fomart-sales-' + account, { ifAvailable: true }, lock => lock ? run() : undefined)
  else await run()
}

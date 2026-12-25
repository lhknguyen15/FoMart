import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '../api/client'
import type { SaleResponse } from '../api/sales'
import type { Account } from '../api/users'
import { ApiError } from '../api/types'
import { formatDateTime, formatMoney } from '../lib/format'
import { useAuthStore } from '../stores/useAuthStore'
import { db, receipts, type Catalog, type Receipt } from './db'
import { receiptAccount, useOnline } from './useOfflineSales'
import { matches } from './syncQueue'
import { ReceiptReview } from './ReceiptReview'

export function OwnerApprovals({ staff }: { staff: Account[] }) {
  const owner = useAuthStore(s => s.session?.user)
  const [open, setOpen] = useState(false)
  if (owner?.role !== 'owner') return null
  return <section className="grid gap-3 rounded-xl border border-line p-4">
    <button type="button" aria-expanded={open} className="min-h-12 text-left font-semibold text-brand-700"
      onClick={() => setOpen(!open)}>Duyệt hóa đơn ngoại tuyến trên máy này</button>
    {open && <ApprovalList key={owner.id} owner={owner} staff={staff} />}
  </section>
}

type Seller = Pick<Account, 'id' | 'name' | 'isActive'>

async function verifyReceipt(row: Receipt, sellerId: number, ownerId: number) {
  const session = useAuthStore.getState().session
  const current = await db.receipts.get(row.id)
  const total = row.body.lines.reduce((sum, line) => {
    const price = line.unitId == null ? line.unitPrice : line.expectedPrice
    return sum + (price ?? NaN) * line.qty
  }, 0)
  if (session?.user.id !== ownerId || session.user.role !== 'owner' ||
      useAuthStore.getState().session?.loginId !== session.loginId ||
      !Number.isSafeInteger(total) || total !== row.total ||
      !current || current.account !== receiptAccount(sellerId) || current.verifyOnly ||
      current.id !== row.body.id || current.total !== row.total || JSON.stringify(current.body) !== JSON.stringify(row.body) ||
      (current.lease && current.lease.until > Date.now()))
    throw Error()
}

function ApprovalList({ owner, staff }: { owner: Omit<Seller, 'isActive'>; staff: Account[] }) {
  const client = useQueryClient()
  const online = useOnline()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const sellers = [{ ...owner, isActive: true }, ...staff]
  const queue = useQuery({
    queryKey: ['offline-approvals', owner.id, staff.map(s => [s.id, s.isActive])],
    gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const { dataResponse: catalog } = await request<Catalog>('/api/sales/offline-catalog', { signal })
      const rows = await Promise.all(sellers.map(async seller => {
        const items = await receipts(receiptAccount(seller.id))
        return items.filter(row => !row.verifyOnly && row.body.paymentMethod === 'cash' && (row.issue || !seller.isActive))
          .map(row => ({ seller, row }))
      }))
      return { catalog, items: rows.flat() }
    },
  })

  async function approve(row: Receipt, seller: Seller, reason: string) {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      await verifyReceipt(row, seller.id, owner.id)
      const { dataResponse: sale } = await request<SaleResponse>('/api/sales/offline/approve', {
        method: 'POST', body: { sellerId: seller.id, reason, sale: row.body },
      })
      if (sale.status !== 'paid' || !matches(row, sale, seller.id) ||
          Date.parse(sale.createdAt) !== Date.parse(row.body.createdAt ?? '')) throw Error()
      await db.transaction('rw', db.receipts, async () => {
        const stored = await db.receipts.get(row.id)
        if (stored?.account === row.account && !stored.verifyOnly && matches(stored, sale, seller.id) &&
            stored.body.createdAt === row.body.createdAt) await db.receipts.delete(row.id)
      })
      setNotice('Đã đối chiếu ' + sale.code + '. ' + sale.warnings.join(' '))
      for (const key of ['sales', 'reports', 'products', 'transfers', 'stock'])
        void client.invalidateQueries({ queryKey: [key] })
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Chưa xác nhận được kết quả. Tải lại để đối chiếu, không thu lại.')
    } finally {
      await queue.refetch()
      setBusy(false)
    }
  }

  return <>
    <p>Chỉ duyệt sau khi kiểm tra tiền mặt, người bán và từng món. Giá lúc thu được giữ nguyên.</p>
    {!online ? <p>Cần kết nối mạng để duyệt.</p> : queue.isError ? <p role="alert">Không tải được dữ liệu đối chiếu.</p>
      : queue.isPending ? <p>Đang đối chiếu…</p> : queue.data.items.length === 0 && <p>Không có hóa đơn cần duyệt trên máy này.</p>}
    {notice && <p role="status">{notice}</p>}
    <button type="button" className="min-h-12 justify-self-start font-semibold underline"
      disabled={!online || busy || queue.isFetching} onClick={() => void queue.refetch()}>Tải lại danh sách</button>
    {online && queue.isSuccess && queue.data.items.map(({ seller, row }) =>
      <form key={row.id} className="grid min-w-0 gap-2 border-t border-line pt-3" onSubmit={event => {
        event.preventDefault()
        const reason = String(new FormData(event.currentTarget).get('reason')).trim()
        if (reason.length >= 5) void approve(row, seller, reason)
        else setNotice('Lý do cần ít nhất 5 ký tự sau khi bỏ khoảng trắng ở hai đầu.')
      }}>
        <h3 className="font-semibold">{seller.name} · {formatDateTime(new Date(row.savedAt).toISOString())} · {formatMoney(row.total)}</h3>
        {!seller.isActive && <p>Tài khoản đã khóa</p>}
        {row.issue && <p>{row.issue}</p>}
        <ReceiptReview row={row} catalog={queue.data.catalog} />
        <label className="grid gap-1">Lý do duyệt
          <input required name="reason" minLength={5} maxLength={300} className="min-h-12 min-w-0 rounded-xl border border-line px-3" />
        </label>
        <label className="flex min-h-12 items-center gap-2">
          <input required type="checkbox" />Đã kiểm tra người bán, từng món và số tiền thực thu
        </label>
        <button type="submit" disabled={busy || queue.isFetching} className="min-h-12 rounded-xl bg-brand-600 px-3 font-semibold text-white disabled:opacity-60">
          Duyệt và ghi nhận {formatMoney(row.total)}
        </button>
      </form>)}
  </>
}

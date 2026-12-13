import { useEffect, useRef, useState } from 'react'
import type { GoodsReceiptResponse } from '../../../api/purchasing'
import { useLocations } from '../../catalog/hooks/useLocations'
import { useSuppliers } from '../../catalog/hooks/useSuppliers'
import { useCompleteReceipt, useLinkReceipt, useOpenOrders, useReceipt } from '../hooks/useGoodsReceipts'
import { action, control, panel, primary, statuses } from '../hooks/usePurchaseOrders'
import { formatMoney } from '../../../lib/format'

type Receipt = GoodsReceiptResponse
type PickerProps = {
  initialOrder?: string
  initialSupplier?: string
  existing?: boolean
  busy: boolean
  choose: (orderId: number, locationId: number) => void
}

export function OrderPicker({ initialOrder = '', initialSupplier = '', existing, busy, choose }: PickerProps) {
  const [supplier, setSupplier] = useState(initialSupplier)
  const [selected, select] = useState(initialOrder)
  const [location, setLocation] = useState('')
  const [page, setPage] = useState(1)
  const suppliers = useSuppliers()
  const locations = useLocations()
  const orders = useOpenOrders(supplier, page)
  const data = orders.data
  const current = data?.items.find(o => String(o.id) === selected)
  const active = locations.data?.filter(l => l.isActive) ?? []
  const place = location || String(active.find(l => l.type === 'storage')?.id ?? active.find(l => l.isDefaultSale)?.id ?? '')
  function go(n: number) { setPage(n); select(supplier === initialSupplier ? initialOrder : '') }
  return <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
    <h2 className="text-lg font-bold">Chọn phiếu đặt đang giao</h2>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="min-w-0">Lọc nhà cung cấp
        <select className={control} value={supplier} onChange={e => { setSupplier(e.target.value); setPage(1); select('') }}>
          <option value="">Tất cả</option>
          {suppliers.data?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {!existing && <label className="min-w-0">Vị trí nhận
        <select className={control} value={place} onChange={e => setLocation(e.target.value)}>
          {active.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>}
    </div>
    {(suppliers.isError || locations.isError) && <button className={action} onClick={() => {
      void suppliers.refetch()
      void locations.refetch()
    }}>Tải lại nhà cung cấp và vị trí</button>}
    {orders.isPaused || orders.isError ? <p role="alert">Không tải được đơn. <button className={action} onClick={() => void orders.refetch()}>Thử lại</button></p>
      : !data ? <p role="status">Đang tải phiếu đặt…</p>
      : !data.items.length ? <p role="status">Không có phiếu đặt đang giao.</p>
      : <label className="block">Phiếu đặt
        <select className={control} value={current?.id ?? ''} onChange={e => select(e.target.value)}>
          <option value="">Chọn phiếu đặt</option>
          {data.items.map(o => <option key={o.id} value={o.id}>{o.code} · {o.supplierName} · {statuses[o.status]}</option>)}
        </select>
      </label>}
    {selected && data && !current && <p className="text-warn" role="status">Đơn không có ở trang này. Kiểm tra trang tiếp theo hoặc trạng thái đơn.</p>}
    {data && (data.totalCount > data.pageSize || page > 1) && <div className="flex flex-wrap items-center gap-3">
      <button className={action} disabled={page === 1} onClick={() => go(page - 1)}>Trước</button>
      Trang {page}
      <button className={action} disabled={page * data.pageSize >= data.totalCount} onClick={() => go(page + 1)}>Sau</button>
    </div>}
    <button className={primary} disabled={!current || (!existing && !active.some(l => String(l.id) === place)) || busy || orders.isError || orders.isFetching || orders.isPaused}
      onClick={() => current && choose(current.id, Number(place))}>{existing ? 'Gắn phiếu đặt' : 'Tạo nháp'}</button>
  </section>
}

export function ChangeOrder({ receipt }: { receipt: Receipt }) {
  const [show, setShow] = useState(false)
  const link = useLinkReceipt(receipt.id)
  function apply(id: number | null) {
    if (window.confirm(id ? 'Dùng nhà cung cấp của phiếu đặt đã chọn?' : 'Bỏ liên kết và giữ nhà cung cấp hiện tại?')) {
      link.mutate(id, { onSuccess: () => setShow(false) })
    }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <button className={action} disabled={link.isPending} onClick={() => setShow(!show)}>
        {show ? 'Đóng lựa chọn' : receipt.purchaseOrderId ? 'Đổi phiếu đặt' : 'Theo phiếu đặt'}
      </button>
      {receipt.purchaseOrderId && <button className={action} disabled={link.isPending} onClick={() => apply(null)}>Bỏ liên kết</button>}
    </div>
    {show && <OrderPicker existing busy={link.isPending} choose={apply} />}
    {link.error && <p className="text-bad" role="alert">{link.error.message}</p>}
  </div>
}

export function Comparison({ receipt }: { receipt: Receipt }) {
  const r = receipt.reconciliation
  if (!r) return null
  const draft = receipt.status === 'draft'
  return <section className="space-y-2 tabular-nums [overflow-wrap:anywhere]">
    <h2 className="text-lg font-bold">{receipt.purchaseOrderCode} · {statuses[r.status]}</h2>
    <p>{draft ? 'Dự kiến sau chuyến này' : 'Tiến độ hiện tại của phiếu đặt'}</p>
    <ul className={panel}>{r.lines.map(l => <li key={l.productId} className="space-y-1 p-3">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{l.productName}</strong>
        <strong className={l.excessBaseQty ? 'text-bad' : l.shortageBaseQty ? 'text-warn' : 'text-brand-700'}>
          {l.excessBaseQty ? 'Thừa ' + l.excessBaseQty + ' ' + l.baseUnitName :
            l.shortageBaseQty ? 'Thiếu ' + l.shortageBaseQty + ' ' + l.baseUnitName : 'Đủ'}
        </strong>
      </div>
      <p>Đặt {l.orderedBaseQty / l.factor} {l.unitName} × {l.factor} = {l.orderedBaseQty} {l.baseUnitName}</p>
      <p className="text-sm text-ink-muted">Đã nhận {l.receivedBaseQty} {l.baseUnitName} · {draft ? 'Lần này' : 'Trên phiếu này'} {l.receiptBaseQty} {l.baseUnitName}</p>
    </li>)}</ul>
  </section>
}

export function ReviewReceipt({ receipt, back }: { receipt: Receipt; back: (message?: string) => void }) {
  const review = receipt.reconciliation!
  const [extra, setExtra] = useState(false)
  const [expiry, setExpiry] = useState(false)
  const pending = useRef(false)
  const [checking, setChecking] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const complete = useCompleteReceipt(receipt.id)
  const latest = useReceipt(receipt.id)
  const over = review.lines.filter(l => l.excessBaseQty && l.receiptBaseQty)
  const warnings = receipt.lines.filter(l => l.expiryWarning)
  const changed = latest.data?.reconciliation?.reviewVersion !== review.reviewVersion
  useEffect(() => { title.current?.focus() }, [])
  function confirm() {
    if (pending.current || !review.reviewVersion || changed) return
    pending.current = true
    complete.mutate({ reviewVersion: review.reviewVersion, confirmOverage: extra, confirmExpiryWarning: expiry }, {
      onError: error => {
        setChecking(true)
        void latest.refetch().then(result => {
          if (result.data?.status === 'draft' && result.isSuccess) {
            back(error.message + ' Kiểm tra lại trạng thái và số lượng trước khi tiếp tục.')
          }
        })
      },
    })
  }
  if (checking) return <p role="status">Đang kiểm tra kết quả nhập kho trên máy chủ…</p>
  return <div className="mx-auto max-w-3xl space-y-4 [overflow-wrap:anywhere]" onKeyDown={e => {
    if (e.key === 'Escape' && !complete.isPending) back()
  }}>
    <h1 ref={title} tabIndex={-1} className="scroll-mt-32 text-2xl font-bold">Xem lại {receipt.code}</h1>
    <p>{receipt.supplierName} · {receipt.locationName}</p>
    <Comparison receipt={receipt} />
    <h2 className="font-semibold">Các dòng nhập</h2>
    <ul className={panel}>{receipt.lines.map(l => <li key={l.id} className="p-3">
      {l.productName} · {l.qty} {l.unitName} {l.lotNo} {l.expiryDate}
      {l.lineTotal != null && ' · ' + formatMoney(l.lineTotal)}
    </li>)}</ul>
    {receipt.total != null && <p className="text-xl font-bold">Tổng {formatMoney(receipt.total)}</p>}
    {!!over.length && <label className="flex min-h-12 items-start gap-3 font-semibold text-bad">
      <input type="checkbox" className="size-6 shrink-0" checked={extra} onChange={e => setExtra(e.target.checked)} />
      Tôi nhận thêm {over.map(l => Math.min(l.excessBaseQty, l.receiptBaseQty) + ' ' + l.baseUnitName + ' ' + l.productName).join(', ')} vượt số đặt
    </label>}
    {!!warnings.length && <label className="flex min-h-12 items-start gap-3 font-semibold text-warn">
      <input type="checkbox" className="size-6 shrink-0" checked={expiry} onChange={e => setExpiry(e.target.checked)} />
      Vẫn nhập hàng hết hạn hoặc cận hạn · {warnings.map(l => l.productName + ' ' + l.expiryDate).join(', ')}
    </label>}
    {changed && <p role="alert">Phiếu đã thay đổi. Quay lại để xem dữ liệu mới.</p>}
    <div className="flex flex-wrap justify-end gap-3">
      <button className={action} disabled={complete.isPending} onClick={() => back()}>Sửa lại</button>
      <button className={primary} onClick={confirm}
        disabled={changed || complete.isPending || (!!warnings.length && !expiry) || (!!over.length && !extra)}>Hoàn tất</button>
    </div>
  </div>
}

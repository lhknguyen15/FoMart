import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { assignPayment, getPayments, type Payment } from '../../../api/payments'
import { useAuthStore } from '../../../stores/useAuthStore'
import { formatDateTime, formatMoney } from '../../../lib/format'

const labels: Record<string, string> = {
  unmatched: 'Chưa khớp', underpaid: 'Thiếu tiền', review: 'Cần kiểm tra',
  refund_needed: 'Cần xem xét hoàn', awaiting_check: 'Chờ kiểm hàng', matched: 'Đã khớp',
}
const button = 'min-h-12 rounded-xl border border-line bg-surface px-4 font-semibold disabled:opacity-50'
const field = 'min-h-12 w-full min-w-0 rounded-xl border border-line bg-paper px-3'

export function PaymentPage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const client = useQueryClient()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [chosen, setChosen] = useState<Payment>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const modal = useRef<HTMLDialogElement>(null)
  const query = useQuery({ queryKey: ['sales', 'payments', status, page], enabled: owner,
    queryFn: ({ signal }) => getPayments(page, status, signal) })

  async function submit(data: FormData) {
    if (!chosen || busy) return
    setBusy(true)
    setError('')
    try {
      await assignPayment(chosen.id, { code: String(data.get('code')).trim().toUpperCase(),
        reason: String(data.get('reason')).trim(), version: chosen.version })
      modal.current?.close()
      setMessage('Đã gán giao dịch ' + chosen.id + '.')
      await client.invalidateQueries({ queryKey: ['sales'] })
    } catch {
      setError('Chưa xác nhận được kết quả. Đóng và kiểm tra lại mã, số tiền và trạng thái trước khi thử lại.')
      void query.refetch()
    } finally { setBusy(false) }
  }

  if (!owner) return <p role="alert">Chỉ chủ tiệm được đối soát chuyển khoản.</p>
  return <section className="mx-auto grid min-w-0 max-w-4xl gap-4">
    <h1 className="text-2xl font-bold">Đối soát chuyển khoản</h1>
    <p className="text-ink-muted">Đối chiếu với ngân hàng trước khi gán. FoMart không tự hoàn tiền.</p>
    <label className="grid gap-1 font-semibold">Trạng thái
      <select className={field} value={status} onChange={e => { setStatus(e.target.value); setPage(1); setMessage('') }}>
        <option value="">Tất cả</option>
        {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {message && <p role="status" className="text-ok">{message}</p>}
    {query.isPending ? <p role="status">Đang tải giao dịch…</p>
      : query.isError ? <div role="alert">Không tải được giao dịch. <button className={button} onClick={() => void query.refetch()}>Thử lại</button></div>
      : query.data.items.length === 0 ? <p>Không có giao dịch phù hợp.</p>
      : query.data.items.map(p => <article key={p.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="grid gap-1 wrap-anywhere">
          <p className="text-sm text-ink-muted">{formatDateTime(p.occurredAt)} · SePay #{p.id}</p>
          <strong className="text-xl tabular-nums">{formatMoney(p.amount)} · {labels[p.status]}</strong>
          {p.code && <p>{p.code} · {p.source === 'assignment' ? 'Chủ gán' : p.source === 'manual' ? 'Xác nhận tay' : 'SePay'}</p>}
          {p.conflict && <p className="text-bad">Dữ liệu gửi lại khác bản đầu. Cần kiểm tra.</p>}
          {p.difference > 0 && <p className="text-warn">{p.status === 'underpaid' ? 'Thiếu' : p.status === 'matched' ? 'Dư' : 'Chênh lệch'} {formatMoney(p.difference)}</p>}
        </div>
        {p.status === 'unmatched' && !p.conflict && <button className={button} onClick={() => {
          // The previous form may still be mounted until the queued close event runs.
          modal.current?.querySelector('form')?.reset()
          setChosen(p); setMessage(''); setError(''); modal.current?.showModal()
        }}>Chọn hóa đơn</button>}
      </article>)}
    <div className="flex flex-wrap gap-2">
      <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button>
      <button className={button} disabled={!query.data || page >= query.data.totalPages} onClick={() => setPage(page + 1)}>Trang sau</button>
    </div>
    <dialog ref={modal} aria-labelledby="assign-title" onClose={event => {
      if (!event.currentTarget.open) setChosen(undefined)
    }}
      onCancel={event => { if (busy) event.preventDefault() }}
      className="m-auto w-[min(28rem,94vw)] rounded-2xl bg-surface p-4 text-ink backdrop:bg-ink/50">
      {chosen && <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void submit(new FormData(e.currentTarget)) }}>
        <h2 id="assign-title" className="text-xl font-bold">Gán giao dịch #{chosen.id}</h2>
        <p>{formatMoney(chosen.amount)} · Có thể chốt bán và trừ kho ngay.</p>
        <label>Mã hóa đơn<input className={field} name="code" required pattern="[Hh][Dd][0-9]{8}" placeholder="HD00001234" /></label>
        <label>Lý do<input className={field} name="reason" required maxLength={200} /></label>
        {error && <p role="alert">{error}</p>}
        <button type="button" disabled={busy} className={button} onClick={() => modal.current?.close()}>Quay lại</button>
        <button disabled={busy} className="min-h-12 rounded-xl bg-brand-600 font-bold text-white">Xác nhận gán</button>
      </form>}
    </dialog>
  </section>
}

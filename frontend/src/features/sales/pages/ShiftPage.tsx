import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, RefreshCw } from 'lucide-react'
import { request } from '../../../api/client'
import { ApiError } from '../../../api/types'
import { formatDateTime, formatMoney, todayInVietnam } from '../../../lib/format'
import { receipts } from '../../../offline/db'
import { receiptAccount, useOnline } from '../../../offline/useOfflineSales'
import { useAuthStore } from '../../../stores/useAuthStore'
import { rememberShift, useShifts, type Shift, type Totals } from '../hooks/useShifts'

const button = 'min-h-12 rounded-xl border px-4 font-semibold disabled:opacity-50'
const primary = button + ' bg-brand-600 text-white'
const card = 'space-y-3 rounded-2xl border border-black/10 bg-white p-4 sm:p-5'
const status: Record<string, string> = { paid: 'Đã trả', pending_payment: 'Chờ chuyển khoản', cancelled: 'Đã hủy' }

function Amounts({ value }: { value: Totals }) {
  return <dl className="space-y-1 tabular-nums">
    {[
      ['Đã nhận · ' + value.paidCount + ' đơn', formatMoney(value.total)],
      ['Tiền mặt', formatMoney(value.cash)],
      ['Chuyển khoản', formatMoney(value.transfer)],
      ['Đang chờ · ' + value.pendingCount + ' đơn', formatMoney(value.pending)],
    ].map(([label, amount]) => <div key={label} className="flex flex-wrap justify-between gap-x-2 first:font-bold first:text-brand-700">
      <dt>{label}</dt><dd>{amount}</dd>
    </div>)}
  </dl>
}

function Outside({ scope }: { scope: string }) {
  const [day, setDay] = useState(todayInVietnam)
  const query = useQuery({
    queryKey: ['sales', 'shifts', scope, 'outside', day],
    enabled: !!day,
    refetchInterval: 30000,
    queryFn: async ({ signal }) => (await request<Totals>('/api/shifts/outside?date=' + day, { signal })).dataResponse,
  })
  return <section className={card}>
    <label className="flex flex-wrap items-center justify-between gap-2 font-bold">Ngoài ca · ngày nhận tiền
      <input type="date" className="min-h-12 max-w-full rounded-lg border px-2" min="2000-01-01" max={todayInVietnam()}
        value={day} onChange={e => setDay(e.target.value)} />
    </label>
    {!day ? 'Chọn ngày' : query.isError ? <p role="alert">{query.error.message}</p> :
      query.data ? <Amounts value={query.data} /> : 'Đang tải…'}
  </section>
}

async function waiting(s: Shift) {
  const rows = await receipts(receiptAccount(s.sellerId))
  return rows.filter(r => r.body.shiftId === s.id).length
}

function Review({ shift, other, cancel, submit, busy, error }: {
  shift: Shift; other: boolean; cancel: () => void; submit: (reason?: string) => void; busy: boolean; error?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState('')
  const queue = useQuery({ queryKey: ['shift-queue', shift.id], queryFn: () => waiting(shift), gcTime: 0 })
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => dialog.close?.()
  }, [])
  return <dialog ref={ref} aria-labelledby="review" className="m-auto w-[min(92vw,30rem)] space-y-4 rounded-2xl p-5 backdrop:bg-black/50"
    onCancel={event => { event.preventDefault(); if (!busy) cancel() }}>
    <h2 id="review" className="text-xl font-bold">Bàn giao · {shift.sellerName} #{shift.sellerId}</h2>
    <p>Mở lúc {formatDateTime(shift.openedAt)}</p>
    <Amounts value={shift.current} />
    <p>Số bàn giao sẽ được giữ nguyên. Hãy kiểm tra đơn chưa gửi trên các máy khác vì máy này không xem được các đơn đó.</p>
    {queue.isError ? <p role="alert">Không đọc được hàng đợi.</p> : !!queue.data &&
      <Link className="block underline" to="/">Còn {queue.data} đơn trên máy này. Về quầy để đồng bộ hoặc đối soát.</Link>}
    {other && <label className="block font-semibold">Lý do đóng hộ (5–300 ký tự)
      <textarea className="block w-full rounded-xl border p-2" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} />
    </label>}
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <button className={button} disabled={busy} onClick={cancel}>Quay lại</button>
      <button className={primary} disabled={busy || queue.data !== 0 || (other && reason.trim().length < 5)}
        onClick={() => submit(other ? reason.trim() : undefined)}>Xác nhận đóng ca</button>
    </div>
  </dialog>
}

export function ShiftPage() {
  const session = useAuthStore(s => s.session)
  const online = useOnline()
  if (!session) return null
  if (!online) return <div role="status" className={card}>Cần kết nối mạng để xem, mở hoặc đóng ca. <Link className="underline" to="/">Về quầy</Link></div>
  const scope = session.user.id + '/' + session.loginId
  return <History key={scope} scope={scope} user={session.user.id} owner={session.user.role === 'owner'} />
}

function History({ user, owner, scope }: { user: number; owner: boolean; scope: string }) {
  const [all, setAll] = useState(false)
  const [page, setPage] = useState(1)
  const [review, setReview] = useState<{ shift: Shift; closeId: string }>()
  const openId = useRef<string | null>(null)
  const query = useShifts(all, page)
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: ['sales', 'shifts'] })
  const save = useMutation({
    mutationFn: async (reason?: string) => {
      if (!navigator.onLine) throw new Error('Cần kết nối mạng.')
      if (review && await waiting(review.shift)) throw new Error('Còn đơn chưa đồng bộ tại quầy.')
      if (review) return (await request<Shift>('/api/shifts/' + review.shift.id + '/close', {
        method: 'POST', body: { closeId: review.closeId, version: review.shift.version, reason },
      })).dataResponse
      openId.current ??= crypto.randomUUID()
      return (await request<Shift>('/api/shifts', { method: 'POST', body: { id: openId.current } })).dataResponse
    },
    onSuccess: async s => {
      rememberShift(s.sellerId, s.closedAt ? undefined : s.id)
      client.removeQueries({ queryKey: ['sales', 'shifts'], type: 'inactive' })
      openId.current = null
      setReview(undefined)
      await refresh()
    },
    onError: async error => {
      if (error instanceof ApiError && error.status === 409) {
        setReview(undefined)
        openId.current = null
        await refresh()
      }
    },
  })
  const busy = save.isPending
  return <div className="mx-auto max-w-3xl space-y-4 pb-8">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Clock />{all ? 'Ca bán' : 'Ca của tôi'}</h1>
      <button className={button} onClick={() => void refresh()}><RefreshCw className="mr-2 inline" size={16} />Làm mới</button>
    </div>
    {owner && <button className={button} disabled={busy} onClick={() => { setAll(!all); setPage(1); save.reset() }}>
      {all ? 'Ca của tôi' : 'Tất cả nhân viên'}
    </button>}
    {all && <Outside scope={scope} />}
    {!review && save.error && <p role="alert">{save.error.message}</p>}
    {query.isError ? <p role="alert">{query.error.message} <button className={button} onClick={() => void refresh()}>Thử lại</button></p> :
      !query.data ? <p role="status">Đang tải ca…</p> : <>
        {!all && page === 1 && !query.data.items.some(s => !s.closedAt) &&
          <section className={card}><p>Đang bán ngoài ca</p>
            <button className={primary} disabled={busy} onClick={() => save.mutate(undefined)}>Mở ca</button>
          </section>}
        {all && !query.data.items.length && <p>Chưa có ca.</p>}
        {query.data.items.map(s => <article key={s.id} className={card}>
          <h2 className="text-lg font-bold">{s.closedAt ? 'Đã đóng' : 'Đang mở'} · {s.sellerName} #{s.sellerId}</h2>
          <p>{formatDateTime(s.openedAt)}{s.closedAt && ' – ' + formatDateTime(s.closedAt)}</p>
          {s.reason && <p className="break-words">#{s.closedBy} đóng hộ · {s.reason}</p>}
          {s.handover && <details>
            <summary className="min-h-12 cursor-pointer font-semibold">Khi bàn giao · {formatMoney(s.handover.total)}</summary>
            <Amounts value={s.handover} />
          </details>}
          {s.handover && <h3 className="font-semibold">Hiện tại</h3>}
          <Amounts value={s.current} />
          {s.pendingCodes?.map(code => <Link className="inline-flex min-h-12 items-center pr-3 underline" key={code} to={'/hoa-don?keyword=' + code}>Đơn chờ {code}</Link>)}
          {!!s.changes.length && s.handover && <details>
            <summary className="min-h-12 cursor-pointer font-semibold">{s.changes.length} thay đổi sau bàn giao · {formatMoney(s.current.total - s.handover.total)}</summary>
            {s.changes.map(c => <p key={c.code}>{c.code} · {c.previous ? status[c.previous] : 'Gửi muộn'} → {status[c.status]} · {formatMoney(c.delta)}</p>)}
          </details>}
          {!s.closedAt && <button className={primary} disabled={busy} onClick={() => {
            save.reset()
            setReview({ shift: s, closeId: crypto.randomUUID() })
          }}>{s.sellerId === user ? 'Đóng ca' : 'Đóng hộ'}</button>}
        </article>)}
        {(page > 1 || query.data.totalPages > 1) && <div className="flex items-center justify-between">
          <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</button>
          Trang {page}
          <button className={button} disabled={page >= query.data.totalPages} onClick={() => setPage(page + 1)}>Sau</button>
        </div>}
      </>}
    {review && <Review shift={review.shift} other={review.shift.sellerId !== user} busy={busy}
      error={save.error?.message} cancel={() => { setReview(undefined); save.reset() }} submit={reason => save.mutate(reason)} />}
  </div>
}

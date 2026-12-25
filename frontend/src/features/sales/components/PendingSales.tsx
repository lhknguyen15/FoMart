import { QrCodeIcon } from '@phosphor-icons/react'
import { lazy, Suspense, useState } from 'react'
import { useOnline } from '../../../offline/useOfflineSales'
import { ApiError } from '../../../api/types'
import { usePayments } from '../hooks/usePayments'
import { formatDateTime, formatMoney } from '../../../lib/format'
import { useCancelSale, useConfirmSalePayment, usePendingSales } from '../hooks/useSales'

// Mã QR tải lười: thư viện qrcode chỉ tải khi có hóa đơn chuyển khoản cần hiện mã.
const VietQrPanel = lazy(() => import('./VietQrPanel').then((module) => ({ default: module.VietQrPanel })))

interface PendingSalesProps {
  focusId?: string // hóa đơn vừa tạo ở máy này: mở sẵn mã QR cho khách quét
  onlyId?: string // trang chi tiết hóa đơn: chỉ hiện đúng hóa đơn này
}

// Hóa đơn chờ chuyển khoản (UC-05): giỏ đã được giữ lại để bán tiếp khách khác; khách chuyển xong thì bấm "Đã nhận".
export function PendingSales({ focusId, onlyId }: PendingSalesProps) {
  const online = useOnline()
  const pending = usePendingSales()
  const payments = usePayments()
  const confirm = useConfirmSalePayment()
  const cancel = useCancelSale()
  // Chỉ còn lô hết hạn (409): hỏi xác nhận đã kiểm hàng trên tay rồi gửi lại (BR-05).
  const [expiredPrompt, setExpiredPrompt] = useState<{ id: string; message: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Người bán tự mở/đóng mã QR từng hóa đơn; chưa bấm thì hóa đơn vừa tạo mở sẵn.
  const [qrToggled, setQrToggled] = useState<Record<string, boolean>>({})
  const isQrOpen = (id: string) => qrToggled[id] ?? id === focusId

  const items = (pending.data?.items ?? []).filter((sale) => !onlyId || sale.id === onlyId)
  const busy = cancel.isPending || confirm.isPending
  const alert = error && <div role="alert" className="flex items-center justify-between gap-2 font-semibold text-bad">
    <span>{error}</span>
    <button type="button" className="min-h-11 shrink-0 underline" onClick={() => setError(null)}>Đã hiểu</button>
  </div>
  if (items.length === 0) return alert

  const received = (id: string, confirmExpired = false) => {
    setError(null)
    confirm.mutate(
      { id, confirmExpired },
      {
        onSuccess: () => setExpiredPrompt(null),
        onError: (caught) => {
          if (caught instanceof ApiError && caught.status === 409 && caught.message.includes('hết hạn')) setExpiredPrompt({ id, message: caught.message })
          else setError(caught instanceof ApiError ? caught.message : 'Không xác nhận được.')
        },
      },
    )
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="pending-title">
      <h2 id="pending-title" className="text-lg font-semibold">
        Chờ chuyển khoản · {items.length}
      </h2>
      {alert}
      <ul className="flex flex-col overflow-hidden rounded-xl border border-warn/40 bg-surface">
        {items.map((sale) => {
          const payment = payments.data?.find(p => p.saleId === sale.id)
          const check = payment?.status === 'awaiting_check'
          return (
          <li key={sale.id} className="flex flex-col gap-2 border-b border-line px-3 py-2.5 last:border-b-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold tabular-nums">{sale.code}</span>
              <span className="text-lg font-bold tabular-nums">{formatMoney(sale.total)}</span>
            </div>
            <span className="text-sm text-ink-muted">
              {sale.lineCount} món · {formatDateTime(sale.createdAt)} · {sale.createdByName}
            </span>
            {check && <p className="font-semibold text-warn">Đã nhận đủ · Chờ kiểm hàng hết hạn. Không thu thêm.</p>}
            {payment?.status === 'underpaid' && <p className="font-semibold text-warn">
              Đã nhận {formatMoney(payment.amount)} · Thiếu {formatMoney(payment.difference)}. Kiểm tra ngân hàng trước khi xác nhận.
            </p>}
            {!online ? <p className="text-sm text-warn">Mất mạng · Kết nối lại để kiểm tra chuyển khoản.</p> : <>
            {!payment && isQrOpen(sale.id) && (
              <Suspense fallback={<p className="text-sm text-ink-muted">Đang tạo mã QR…</p>}>
                <VietQrPanel code={sale.code} total={sale.total} />
              </Suspense>
            )}
            {expiredPrompt?.id === sale.id && (
              <div role="alert" className="flex flex-col gap-2 rounded-lg border border-warn/50 bg-warn/10 p-2 text-sm">
                <p className="font-semibold text-warn">{expiredPrompt.message}</p>
                <button type="button" disabled={busy} onClick={() => received(sale.id, true)} className="min-h-11 rounded-lg bg-warn px-3 font-semibold text-white">
                  Đã kiểm hàng, vẫn bán
                </button>
              </div>
            )}
            <div className="grid grid-cols-[1fr_auto_auto] gap-2">
              <button
                type="button"
                onClick={() => received(sale.id, check)}
                disabled={busy}
                className="h-12 rounded-lg bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:opacity-60"
              >
                {check ? 'Đã kiểm hàng, vẫn bán' : 'Đã nhận tiền'}
              </button>
              <button
                type="button"
                disabled={!!payment}
                aria-expanded={!payment && isQrOpen(sale.id)}
                onClick={() => setQrToggled((state) => ({ ...state, [sale.id]: !isQrOpen(sale.id) }))}
                className="flex h-12 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-semibold text-ink active:bg-brand-50"
              >
                <QrCodeIcon size="1.25em" weight="bold" aria-hidden="true" />
                Mã QR
              </button>
              <button
                type="button"
                onClick={() => {
                  if (payment && !window.confirm('Đã có tiền vào. Bỏ hóa đơn và chuyển sang xem xét hoàn?')) return
                  setError(null)
                  cancel.mutate({
                    id: sale.id, expectedStatus: 'pending_payment', expectedPaymentVersion: payment?.version,
                    reason: payment ? 'Bỏ hóa đơn đã có tiền vào' : 'Khách không chuyển khoản',
                  }, {
                    onError: caught => setError(sale.code + ' · ' + (caught instanceof ApiError ? caught.message : 'Không bỏ được hóa đơn.')),
                  })
                }}
                disabled={busy || payment?.status === 'matched'}
                className="h-12 rounded-lg border border-line bg-surface px-4 font-semibold text-ink active:bg-brand-50 disabled:opacity-60"
              >
                Bỏ
              </button>
            </div>
            </>}
          </li>
          )
        })}
      </ul>
    </section>
  )
}

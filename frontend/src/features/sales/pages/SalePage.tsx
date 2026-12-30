import { CheckCircleIcon, WarningIcon } from '@phosphor-icons/react'
import { useMemo, useRef, useState } from 'react'
import { db, enqueue, type OfflineUnit, type Snapshot } from '../../../offline/db'
import { useOfflineSales } from '../../../offline/useOfflineSales'
import { OfflinePicker } from '../../../offline/OfflinePicker'
import { ReceiptReview } from '../../../offline/ReceiptReview'
import { normalizeBarcode } from '../../../lib/barcode'
import { usePaymentNotice } from '../hooks/usePayments'
import { useActiveShift } from '../hooks/useShifts'
import { Link } from 'react-router'
import type { PaymentMethod, SaleResponse } from '../../../api/sales'
import { ApiError } from '../../../api/types'
import { ScanPanel } from '../../../components/ui/ScanPanel'
import { scanFeedback, unlockAudio } from '../../../lib/feedback'
import { formatDateTime, formatMoney } from '../../../lib/format'
import { cartTotal, useCartStore } from '../../../stores/useCartStore'
import { ProductPicker } from '../../catalog/components/ProductPicker'
import { useBarcodeLookup } from '../../catalog/hooks/useProducts'
import { QuickProductForm } from '../../catalog/components/QuickProductForm'
import { CartList, QuantityDialog } from '../components/CartList'
import { CheckoutBar } from '../components/CheckoutBar'
import { PendingSales } from '../components/PendingSales'
import { UndeclaredItemForm } from '../components/UndeclaredItemForm'
import { useCreateSale, useSale } from '../hooks/useSales'

// Kết quả lần quét / chọn gần nhất, hiện ngay dưới camera (DESIGN.md: Scan Result Card).
type Notice =
  | { kind: 'added'; name: string; unit: string; price: number }
  | { kind: 'missing'; code: string }
  | { kind: 'blocked'; message: string }

// Màn hình bán hàng (UC-05, SC-03): quét / tìm → giỏ → tiền mặt hoặc chuyển khoản.
// Bốn nguồn mã đi chung một hàm handleCode: camera, máy quét bàn phím, gõ mã trong ô tìm, chụp ảnh (ADR-0003 mục 5).
export function SalePage() {
  const lines = useCartStore((state) => state.lines)
  const saleId = useCartStore((state) => state.saleId)
  const addDeclared = useCartStore((state) => state.addDeclared)
  const addUndeclared = useCartStore((state) => state.addUndeclared)
  const setQty = useCartStore((state) => state.setQty)
  const resetCart = useCartStore((state) => state.reset)
  const lookup = useBarcodeLookup()
  const createSale = useCreateSale()
  const { shiftId, known, refresh } = useActiveShift()
  const paymentNotice = usePaymentNotice()

  const [notice, setNotice] = useState<Notice | null>(null)
  const [undeclaredFor, setUndeclaredFor] = useState<{ code?: string } | null>(null)
  const [quickCode, setQuickCode] = useState('')
  const [selectedLine, setSelectedLine] = useState<(typeof lines)[number] | null>(null)
  const editing = selectedLine && lines.includes(selectedLine) ? selectedLine : null
  const [created, setOutcome] = useState<SaleResponse | null>(null)
  const latest = useSale(created?.status === 'pending_payment' ? created.id : '')
  const outcome = latest.data ?? created
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  // Chỉ còn lô hết hạn (409, BR-05): người bán xác nhận đã kiểm hàng trên tay rồi gửi lại cùng id hóa đơn.
  const [expiredPrompt, setExpiredPrompt] = useState<{ lines: typeof lines; method: PaymentMethod; cashGiven?: number; message: string } | null>(null)

  const { online, catalog, rows, account, message, setMessage } = useOfflineSales()
  const buttons = useMemo(() => catalog?.items.filter(item => item.quickButtonOrder != null)
    .sort((a, b) => a.quickButtonOrder! - b.quickButtonOrder!) ?? [], [catalog])
  const [checked, setChecked] = useState<typeof lines>()
  const [saving, setSaving] = useState(false)
  const recording = useRef(false)
  const busy = saving || createSale.isPending
  const units = lines.map(line => catalog?.items.find(u => u.unitId === line.unitId))
  const requiresCheck = units.some(u => u?.trackExpiry)
  const outdated = lines.some((line, i) => line.unitId !== null && units[i]?.salePrice !== line.unitPrice)
  const blocked = !catalog || outdated || (requiresCheck && checked !== lines)
  const total = cartTotal(lines)
  const pickLocal = (unit: OfflineUnit) => {
    addDeclared({ unitId: unit.unitId, productName: unit.productName, unitName: unit.unitName, unitPrice: unit.salePrice })
    setNotice({ kind: 'added', name: unit.productName, unit: unit.unitName, price: unit.salePrice })
    scanFeedback('ok')
  }

  async function record(method: PaymentMethod, cashGiven: number | undefined, verifyOnly: boolean) {
    if (recording.current) return
    recording.current = true
    setSaving(true)
    const body: Snapshot = {
      id: saleId, shiftId, paymentMethod: method, cashGiven, createdAt: new Date().toISOString(),
      locationId: catalog?.locationId,
      lines: lines.map((l, i) => l.unitId === null
        ? { name: l.productName, unitPrice: l.unitPrice, qty: l.qty }
        : { unitId: l.unitId, qty: l.qty, expectedPrice: l.unitPrice, expectedFactor: units[i]?.factor,
            checkedExpiry: checked === lines }),
    }
    try {
      const labels = lines.map(line => [line.productName, line.unitName].filter(Boolean).join(' · '))
      await enqueue(account, body, total, verifyOnly, labels)
      if (useCartStore.getState().saleId === saleId) resetCart()
      setOutcome(null)
      setNotice(null)
      setMessage(verifyOnly ? 'Chưa rõ kết quả. Không thu lại.' : 'Đã lưu trên máy · Chưa gửi · ' + formatMoney(total))
    } catch {
      setCheckoutError(verifyOnly ? 'Chưa rõ kết quả. Không thu lại. Kiểm tra hóa đơn trên máy chủ.' :
        'Không lưu được trên máy. Kiểm tra bộ nhớ và giữ nguyên giỏ.')
    } finally {
      recording.current = false
      setSaving(false)
    }
  }
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0)

  // Một mã vừa nhận được, từ bất kỳ nguồn nào: tra mã → thêm vào giỏ (UC-05 bước 2-3).
  const handleCode = async (raw: string) => {
    if (busy || quickCode || editing) return
    if (!online) {
      const unit = catalog?.items.find(u => u.barcode && u.barcode === normalizeBarcode(raw))
      if (unit) pickLocal(unit)
      else setNotice({ kind: 'missing', code: raw.trim() })
      return
    }
    setOutcome(null)
    try {
      const item = await lookup(raw)
      if (item.productStatus === 'inactive') {
        scanFeedback('warn')
        setNotice({ kind: 'blocked', message: `${item.productName} đã ngừng kinh doanh.` })
        return
      }
      addDeclared({ unitId: item.unitId, productName: item.productName, unitName: item.unitName, unitPrice: item.salePrice })
      scanFeedback('ok')
      setNotice({ kind: 'added', name: item.productName, unit: item.unitName, price: item.salePrice })
    } catch (error) {
      scanFeedback('warn')
      if (error instanceof ApiError && error.status === 404) setNotice({ kind: 'missing', code: raw.trim() })
      else setNotice({ kind: 'blocked', message: error instanceof ApiError ? error.message : 'Không tra được mã.' })
    }
  }

  const checkout = (method: PaymentMethod, cashGiven?: number, confirmExpired = false) => {
    unlockAudio()
    setCheckoutError(null)
    if (busy || quickCode || editing || !lines.length) return
    if (!online) {
      if (method === 'cash' && !blocked && catalog && Date.now() - Date.parse(catalog.generatedAt) <= 86400000)
        void record(method, cashGiven, false)
      return
    }
    createSale.mutate(
      {
        id: saleId, shiftId,
        paymentMethod: method,
        cashGiven: method === 'cash' ? cashGiven : undefined,
        lines: lines.map((line) =>
          line.unitId !== null
            ? { unitId: line.unitId, unitPrice: line.unitPrice, qty: line.qty, confirmExpired }
            : { name: line.productName, unitPrice: line.unitPrice, qty: line.qty },
        ),
      },
      {
        onSuccess: ({ sale }) => {
          resetCart()
          setExpiredPrompt(null)
          setNotice(null)
          setOutcome(sale)
          scanFeedback('ok')
        },
        onError: (error) => {
            if (error instanceof ApiError && error.status === 409) void refresh()
          if (error instanceof ApiError && (error.isNetworkError || error.status >= 500)) {
            void record(method, cashGiven, true)
          } else if (error instanceof ApiError && error.status === 409 && error.message.includes('hết hạn')) {
            setExpiredPrompt({ lines, method, cashGiven, message: error.message })
          } else {
            // Giỏ và id hóa đơn giữ nguyên: bấm lại an toàn, server không ghi trùng (NFR-05).
            setCheckoutError(error instanceof ApiError ? error.message : 'Không lưu được hóa đơn. Thử lại.')
          }
        },
      },
    )
  }

  return (
    <div onPointerDown={unlockAudio} className="grid gap-4 pb-[calc(17rem+env(safe-area-inset-bottom))] lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-6 lg:pb-4 xl:grid-cols-[minmax(0,1fr)_28rem] 2xl:grid-cols-[minmax(0,1fr)_32rem]">
      <h1 className="sr-only">Bán hàng</h1>

      <div className="flex min-w-0 flex-col gap-4">
        <ScanPanel onCode={(code) => void handleCode(code)} />

        <div aria-live="polite">
          {notice?.kind === 'added' && (
            <div className="flex items-center gap-3 rounded-xl border-2 border-ok bg-ok/10 px-4 py-3">
              <CheckCircleIcon size="1.75rem" weight="fill" className="shrink-0 text-ok" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{notice.name}</p>
                <p className="tabular-nums">
                  {notice.unit} · <span className="font-semibold">{formatMoney(notice.price)}</span>
                </p>
              </div>
            </div>
          )}
          {notice?.kind === 'missing' && !quickCode && (
            <div className="flex flex-col gap-2 rounded-xl border-2 border-warn bg-warn/10 px-4 py-3">
              <p className="font-semibold text-warn">
                Mã <span className="tabular-nums">{notice.code}</span> chưa có trong danh mục.
              </p>
              {online && <button type="button" className="min-h-12 self-start rounded-xl bg-brand-600 px-4 font-semibold text-white"
                onClick={() => { setUndeclaredFor(null); setQuickCode(normalizeBarcode(notice.code)) }}>
                Tạo nhanh sản phẩm
              </button>}
              <button
                type="button"
                onClick={() => setUndeclaredFor({ code: notice.code })}
                className="min-h-11 self-start rounded-lg border border-warn bg-surface px-3 text-sm font-semibold"
              >
                Bán như hàng chưa khai báo
              </button>
            </div>
          )}
          {notice?.kind === 'blocked' && (
            <p className="flex items-center gap-2 rounded-xl border-2 border-bad bg-bad/10 px-4 py-3 font-semibold text-bad">
              <WarningIcon size="1.5rem" weight="bold" className="shrink-0" aria-hidden="true" />
              {notice.message}
            </p>
          )}
        </div>

        {quickCode && <>
          <p className="text-sm">Chủ tiệm duyệt giá trong Tồn kho sau khi tạo.</p>
          <QuickProductForm atTill barcode={quickCode} onCancel={() => setQuickCode('')} onCreated={product => {
            setQuickCode('')
            const unit = product.units.find(u => u.isBase)
            if (!unit) {
              setNotice({ kind: 'blocked', message: 'Đã tạo sản phẩm. Hãy quét lại mã để thêm vào giỏ.' })
              return
            }
            addDeclared({ unitId: unit.id, unitPrice: unit.salePrice, productName: product.name, unitName: unit.name })
            setNotice({ kind: 'added', name: product.name, unit: unit.name, price: unit.salePrice })
            scanFeedback('ok')
          }} />
        </>}
        {undeclaredFor && (
          <UndeclaredItemForm
            scannedCode={undeclaredFor.code}
            onCancel={() => setUndeclaredFor(null)}
            onAdd={(values) => {
              addUndeclared(values.name, values.unitPrice, values.qty)
              setUndeclaredFor(null)
              setNotice(null)
            }}
          />
        )}

        <Link to="/ca-ban" className="flex min-h-12 items-center justify-between rounded-xl bg-white px-4 text-sm font-semibold text-brand-700">
          {shiftId ? 'Đang bán trong ca' : known ? 'Đang bán ngoài ca' : 'Chưa xác định ca'}
          <span className="underline">Ca của tôi</span>
        </Link>
        {!online ? <OfflinePicker items={catalog?.items ?? []} pick={pickLocal} scan={code => void handleCode(code)} /> :
        <ProductPicker
          inputId="sale-search"
          onBarcode={(code) => void handleCode(code)}
          describeItem={(item) => `${item.baseUnitName} · ${formatMoney(item.baseSalePrice)} · tồn ${item.totalStock}`}
          describeUnit={(unit) => formatMoney(unit.salePrice)}
          onPick={(product, unit) => {
            addDeclared({ unitId: unit.id, productName: product.name, unitName: unit.name, unitPrice: unit.salePrice })
            setNotice({ kind: 'added', name: product.name, unit: unit.name, price: unit.salePrice })
          }}
        />}
        {!undeclaredFor && !quickCode && buttons.length > 0 && (
          <div role="group" aria-label="Bán nhanh" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {buttons.map(unit => <button type="button" key={unit.unitId} disabled={busy}
              className="min-h-16 min-w-0 rounded-xl border border-brand-600 bg-surface px-3 py-2 text-left hover:bg-brand-50 active:bg-brand-100 disabled:opacity-60"
              onClick={() => { setOutcome(null); pickLocal(unit) }}>
              <span className="block break-words font-semibold">{unit.productName}</span>
              <span className="block text-sm text-brand-700">{formatMoney(unit.salePrice)} / {unit.unitName}</span>
            </button>)}
          </div>
        )}
        {!undeclaredFor && !quickCode && (
          <button type="button" onClick={() => setUndeclaredFor({})} className="min-h-11 self-start text-sm font-semibold text-brand-700 underline-offset-4 hover:underline">
            Món không có mã, chưa khai báo?
          </button>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
        {catalog && <p className="text-sm text-ink-muted">Giá cập nhật {formatDateTime(catalog.generatedAt)}</p>}
        {!online && <div role="status" className="rounded-xl border border-warn p-3">
          Mất mạng · Chưa kiểm tra được tồn và lô trên máy chủ.
          {!catalog ? <p>Chưa có danh mục hợp lệ. Kết nối lại trước khi thu tiền.</p>
            : outdated && <p>Hàng trong giỏ khác danh mục. Kiểm tra lại trước khi thu.</p>}
        </div>}
        {message && <p role="status">{message}</p>}
        {rows.length > 0 && <section aria-label="Hóa đơn trên máy" className="grid gap-2 rounded-xl border border-warn p-3">
          <h2 className="font-semibold">Chờ gửi {rows.filter(r => !r.issue).length} · Cần xử lý {rows.filter(r => r.issue).length}</h2>
          <p className="text-sm">Đã thu hoặc đang đối chiếu. Không thu lại. Không xóa dữ liệu trình duyệt.</p>
          {rows.map(r => <div key={r.id} className="border-t border-line py-2">
            {formatDateTime(new Date(r.savedAt).toISOString())} · …{r.id.slice(-6)} · {formatMoney(r.total)}
            <p>{r.issue ?? (r.verifyOnly ? 'Chưa rõ kết quả' : 'Chờ gửi')}</p>
            <ReceiptReview row={r} catalog={catalog} />
            {online && r.issue && <button type="button" className="min-h-12 font-semibold underline"
              onClick={() => void db.receipts.update(r.id, { issue: undefined, next: 0 })}>Thử đồng bộ lại</button>}
          </div>)}
        </section>}
        {paymentNotice && <p role="status" className="rounded-xl border border-ok bg-ok/10 p-3 font-bold">
          {paymentNotice.code} đã nhận {formatMoney(paymentNotice.amount)} qua SePay
          {paymentNotice.difference > 0 && ' · Dư ' + formatMoney(paymentNotice.difference)}
        </p>}
        {outcome && (
          <div role="status" className={`flex flex-col gap-1 rounded-xl border-2 px-4 py-3 ${outcome.status === 'paid' ? 'border-ok bg-ok/10' : 'border-warn bg-warn/10'}`}>
            <p className="font-semibold">
              {outcome.status === 'paid' ? 'Đã bán' : outcome.status === 'cancelled' ? 'Đã hủy' : 'Chờ chuyển khoản'} <span className="tabular-nums">{outcome.code}</span> ·{' '}
              <span className="tabular-nums">{formatMoney(outcome.total)}</span>
            </p>
            {outcome.status === 'pending_payment' && <p className="text-sm">Kiểm tra trạng thái nhận tiền bên dưới trước khi xác nhận.</p>}
            {outcome.change !== null && outcome.change > 0 && (
              <p className="text-lg font-bold tabular-nums">Thối {formatMoney(outcome.change)}</p>
            )}
            <Link to={`/hoa-don/${outcome.id}`} className="flex min-h-11 items-center self-start text-sm font-semibold text-brand-700 underline underline-offset-4">
              Xem hóa đơn
            </Link>
            {outcome.warnings.map((warning) => (
              <p key={warning} className="text-sm font-semibold text-warn">
                {warning}
              </p>
            ))}
          </div>
        )}

        <CartList lines={lines} onQty={setQty} onEdit={setSelectedLine} disabled={busy} />
        {editing && <QuantityDialog line={editing} close={() => setSelectedLine(null)} save={qty => {
          if (qty !== editing.qty) setQty(editing.key, qty)
          setSelectedLine(null)
        }} />}
        <PendingSales focusId={outcome?.status === 'pending_payment' ? outcome.id : undefined} />

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface px-[max(1rem,env(safe-area-inset-left))] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:rounded-xl lg:border lg:p-4">
          <div className="mx-auto flex max-w-3xl flex-col gap-2 lg:max-w-none">
            {online && expiredPrompt?.lines === lines && (
              <div role="alert" className="flex flex-col gap-2 rounded-lg border border-warn/50 bg-warn/10 p-2">
                <p className="text-sm font-semibold text-warn">{expiredPrompt.message}</p>
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <button
                    type="button"
                    onClick={() => checkout(expiredPrompt.method, expiredPrompt.cashGiven, true)}
                    className="min-h-11 rounded-lg bg-warn px-3 font-semibold text-white"
                  >
                    Đã kiểm hàng, vẫn bán
                  </button>
                  <button type="button" onClick={() => setExpiredPrompt(null)} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-semibold">
                    Thôi
                  </button>
                </div>
              </div>
            )}
            {checkoutError && (
              <p role="alert" className="text-sm font-semibold text-bad">
                {checkoutError}
              </p>
            )}
            {!online && requiresCheck && <label className="flex min-h-12 items-center gap-2 font-semibold">
              <input type="checkbox" checked={checked === lines} onChange={e => setChecked(e.target.checked ? lines : undefined)} />
              Tôi đã kiểm tra hạn dùng trên hàng
            </label>}
            {quickCode ? <p className="py-3 font-semibold">Hoàn tất hoặc hủy tạo sản phẩm trước khi thanh toán.</p> : <CheckoutBar
              total={total}
              itemCount={itemCount}
              busy={busy}
              offline={!online}
              blockCash={!online && blocked}
              onCash={(cashGiven) => checkout('cash', cashGiven)}
              onTransfer={() => checkout('transfer')}
            />}
          </div>
        </div>
      </div>
    </div>
  )
}

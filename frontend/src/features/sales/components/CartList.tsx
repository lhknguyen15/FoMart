import { MinusIcon, PlusIcon, ShoppingCartIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { formatMoney } from '../../../lib/format'
import { MAX_QTY, type CartLine } from '../../../stores/useCartStore'

interface CartListProps {
  lines: CartLine[]
  onQty: (key: string, qty: number) => void
  onEdit: (line: CartLine) => void
  disabled?: boolean
}

const stepClass =
  'flex size-11 items-center justify-center rounded-lg border border-line bg-surface text-ink active:bg-brand-50 disabled:opacity-40 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500'

// Giỏ hàng: món mới nhất trên cùng; +/− đổi số lượng, − ở số lượng 1 thì bỏ món (quét nhầm, UC-05).
export function CartList({ lines, onQty, onEdit, disabled = false }: CartListProps) {
  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-surface px-4 py-8 text-center">
        <ShoppingCartIcon size="2.5rem" className="text-brand-600" aria-hidden="true" />
        <p className="font-semibold">Giỏ trống</p>
        <p className="text-sm text-ink-muted">Quét mã hoặc tìm theo tên để thêm món.</p>
      </div>
    )
  }

  return (
    <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface" aria-label="Giỏ hàng">
      {lines.map((line) => (
        // Hai tầng: tên món đọc trọn trên cùng (giỏ hẹp trên điện thoại và cột phải trên máy tính), bên dưới là +/− và thành tiền.
        <li key={line.key} className="flex flex-col gap-1.5 border-b border-line px-3 py-2.5 last:border-b-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2">
            <span className="min-w-0 font-semibold wrap-break-word">{line.productName}</span>
            <span className="ml-auto text-sm text-ink-muted tabular-nums wrap-anywhere">
              {line.unitName ?? 'chưa khai báo'} · {formatMoney(line.unitPrice)}
            </span>
            {line.qty > 1 && (
              <button type="button" aria-label={`Bỏ ${line.productName} khỏi giỏ`} disabled={disabled}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-bad hover:bg-bad/10 disabled:opacity-40"
                onClick={() => onQty(line.key, 0)}>
                <TrashIcon size={20} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className={stepClass}
              onClick={() => onQty(line.key, line.qty - 1)}
              disabled={disabled}
              aria-label={line.qty === 1 ? `Bỏ ${line.productName} khỏi giỏ` : `Bớt một ${line.productName}`}
            >
              {line.qty === 1 ? <TrashIcon size="1.25rem" /> : <MinusIcon size="1.25rem" />}
            </button>
            <button type="button" disabled={disabled} onClick={() => onEdit(line)} aria-haspopup="dialog"
              className="h-11 min-w-12 rounded-lg border border-brand-600 bg-brand-50 px-2 text-lg font-bold text-brand-700 tabular-nums disabled:opacity-40"
              aria-label={`Số lượng ${line.qty}`} aria-description={`Sửa số lượng ${line.productName}`}>
              {line.qty}
            </button>
            <button
              type="button"
              className={stepClass}
              onClick={() => onQty(line.key, line.qty + 1)}
              disabled={disabled || line.qty >= MAX_QTY}
              aria-label={`Thêm một ${line.productName}`}
            >
              <PlusIcon size="1.25rem" />
            </button>
            <span className="ml-auto text-right text-lg font-semibold tabular-nums">{formatMoney(line.unitPrice * line.qty)}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function QuantityDialog({ line, close, save }: { line: CartLine; close: () => void; save: (qty: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [value, setValue] = useState(String(line.qty))
  const qty = Number(value)
  const valid = /^\d+$/.test(value) && qty >= 1 && qty <= MAX_QTY
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    const input = dialog.querySelector('input')!
    input.focus()
    input.select()
    return () => dialog.close?.()
  }, [])

  return <dialog ref={ref} aria-labelledby="quantity-title" onCancel={close}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[min(24rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/50">
    <form className="grid gap-4 wrap-anywhere" onSubmit={event => {
      event.preventDefault()
      if (valid) save(qty)
    }}>
      <div>
        <h2 id="quantity-title" className="text-xl font-bold">{line.productName}</h2>
        <p className="text-sm text-ink-muted">{line.unitName ?? 'Chưa khai báo'} · {formatMoney(line.unitPrice)}</p>
      </div>
      <label className="grid gap-1 font-semibold">
        Số lượng
        <input inputMode="numeric" autoComplete="off" value={value} onChange={event => setValue(event.target.value)}
          aria-invalid={!valid} aria-describedby="quantity-preview"
          className="h-14 min-w-0 rounded-lg border border-line px-3 text-2xl tabular-nums focus:outline-brand-600 aria-invalid:border-bad" />
      </label>
      <p id="quantity-preview" aria-live="polite" className={valid ? 'font-bold tabular-nums' : 'text-bad'}>
        {valid ? `Thành tiền ${formatMoney(qty * line.unitPrice)}` : 'Nhập số nguyên từ 1 đến 9.999.'}
      </p>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <button type="button" className="h-12 rounded-lg border border-line font-semibold" onClick={close}>Thôi</button>
        <button type="submit" disabled={!valid} className="h-12 rounded-lg bg-brand-600 font-semibold text-white disabled:opacity-50">Cập nhật</button>
      </div>
    </form>
  </dialog>
}

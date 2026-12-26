import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useState } from 'react'
import type { StockCountLineRequest } from '../../../api/inventory'
import { stockCountLineSchema, type StockCountLineValues } from '../schemas/stockCountSchema'

interface Props {
  scannedUnitId?: number
  productId: number; productName: string; locationId: number; locationName: string; baseUnitName: string
  units: { id: number; name: string; factor: number }[]; countedQty: number | null; note: string | null
  busy: boolean; error?: string; onSave: (line: StockCountLineRequest) => void; onCancel: () => void
}
const input = 'h-12 w-full rounded-lg border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-2 focus:outline-brand-500/40'

// Đếm theo nhiều đơn vị: 2 thùng + 3 lon. Chỉ hiện số thực đếm, không hiện tồn hệ thống (UC-09).
export function StockCountLineEditor(props: Props) {
  const units = [...props.units].sort((a, b) => b.factor - a.factor)
  const focusUnit = units.find(u => u.id === props.scannedUnitId) ?? units[0]
  let remaining = props.countedQty
  const initial: StockCountLineValues['parts'] = []
  for (const { factor } of units) {
    initial.push({ factor, qty: remaining === null ? null : Math.floor(remaining / factor) })
    if (remaining !== null) remaining %= factor
  }
  const [discard, setDiscard] = useState(false)
  const { register, control, handleSubmit, formState: { errors, isDirty } } = useForm<StockCountLineValues>({ resolver: zodResolver(stockCountLineSchema), defaultValues: { parts: initial, note: props.note ?? '' } })
  const parts = useWatch({ control, name: 'parts' })
  const entered = parts.some(p => p.qty != null)
  const total = parts.reduce((sum, p) => sum + (p.qty ?? 0) * p.factor, 0)
  const submit = (v: StockCountLineValues) => props.onSave({ productId: props.productId, locationId: props.locationId,
    countedQty: v.parts.reduce((sum, p) => sum + (p.qty ?? 0) * p.factor, 0), note: v.note.trim() || null })
  return <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4 rounded-xl border-2 border-brand-600 bg-brand-50 p-4">
    <div><h2 className="text-lg font-semibold">{props.productName}</h2><p className="text-sm text-ink-muted">{props.locationName} · Nhập số hàng bạn đếm được</p></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{units.map((u, i) => <label key={u.id} className="flex flex-col gap-1 font-semibold">{u.name}
      <input autoFocus={u.id === focusUnit?.id} type="number" inputMode="numeric" min="0" step="1" aria-invalid={!!errors.parts?.[i]?.qty} aria-describedby={errors.parts?.[i]?.qty ? `count-unit-error-${u.id}` : undefined} {...register(`parts.${i}.qty`, { setValueAs: value => value === '' || value == null ? null : Number(value) })} className={input} />
      {errors.parts?.[i]?.qty && <span id={`count-unit-error-${u.id}`} className="text-sm text-bad">{errors.parts[i]?.qty?.message}</span>}</label>)}</div>
    <p className="font-semibold tabular-nums" aria-live="polite">{entered ? `Tổng đếm: ${total.toLocaleString('vi-VN')} ${props.baseUnitName}` : 'Chưa đếm. Nhập 0 nếu hết hàng.'}</p>
    {errors.parts?.root && <p role="alert" className="text-bad">{errors.parts.root.message}</p>}
    <label className="flex flex-col gap-1 text-sm font-semibold">Ghi chú<input {...register('note')} maxLength={300} className={input} /></label>
    {props.error && <p role="alert" className="font-semibold text-bad">{props.error}</p>}
    <div className="flex flex-wrap gap-3"><button disabled={props.busy || !entered} className="min-h-14 flex-1 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{props.busy ? 'Đang lưu…' : 'Lưu số đếm'}</button>
      <button type="button" disabled={props.busy} onClick={() => isDirty ? setDiscard(true) : props.onCancel()} className="min-h-12 rounded-lg border border-line bg-surface px-4 font-semibold disabled:opacity-60">Đóng</button></div>
    {discard && <div role="alert" className="flex flex-col gap-2"><p>Bỏ số đếm chưa lưu của dòng này?</p><div className="flex gap-3"><button type="button" onClick={props.onCancel} className="min-h-11 px-3 font-semibold text-bad">Bỏ số chưa lưu</button><button type="button" onClick={() => setDiscard(false)} className="min-h-11 px-3 font-semibold text-brand-700">Tiếp tục đếm</button></div></div>}
  </form>
}

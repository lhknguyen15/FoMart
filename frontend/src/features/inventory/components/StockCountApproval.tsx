import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useState } from 'react'
import type { CountReason, StockCountResponse } from '../../../api/inventory'
import { useApproveStockCount } from '../hooks/useStockCounts'
import { countDecisionSchema, type CountDecisionValues } from '../schemas/stockCountSchema'

const labels: Record<CountReason, string> = { unrecorded_sale: 'Bán không ghi nhận', loss: 'Thất thoát', unknown: 'Không rõ (thất thoát)', unrecorded_receipt: 'Nhập hàng chưa ghi', undelivered_sale: 'Bán đã ghi nhưng không giao', other: 'Khác' }
const input = 'min-h-12 w-full rounded-lg border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-2 focus:outline-brand-500/40'

// Chủ tiệm gán nguyên nhân từng dòng; một transaction áp dụng toàn phiếu, không ghi dở.
export function StockCountApproval({ count }: { count: StockCountResponse }) {
  const changed = count.lines.filter(l => l.diff !== null && l.diff !== 0)
  const approve = useApproveStockCount(count.id)
  const [page, setPage] = useState(0)
  const [reviewed, setReviewed] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm<CountDecisionValues>({ resolver: zodResolver(countDecisionSchema), defaultValues: {
    lines: changed.map(l => ({ lineId: l.id, reason: l.diff! < 0 ? 'unknown' : 'unrecorded_receipt', adjustUnitCost: l.adjustUnitCost ?? '', adjustExpiryDate: l.adjustExpiryDate ?? '' })),
  } })
  const submit = (v: CountDecisionValues) => approve.mutate(v.lines.map(l => ({ ...l, adjustUnitCost: l.adjustUnitCost === '' ? null : l.adjustUnitCost, adjustExpiryDate: l.adjustExpiryDate || null })))
  return <form onSubmit={handleSubmit(submit, invalid => {
    const first = invalid.lines?.findIndex?.(error => !!error) ?? -1
    if (first >= 0) setPage(Math.floor(first / 25))
  })} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 lg:p-6">
    <h2 className="text-lg font-semibold">Duyệt chênh lệch</h2>
    <p className="max-w-prose text-ink-muted">Tồn chưa thay đổi. Kiểm tra nguyên nhân từng dòng trước khi duyệt. Những giao dịch sau lúc gửi phiếu vẫn được giữ nguyên.</p>
    {changed.length === 0 && <p>Không có chênh lệch. Duyệt để đóng phiếu và cập nhật ngày kiểm kê.</p>}
    {changed.slice(page * 25, (page + 1) * 25).map((l, offset) => { const i = page * 25 + offset; return <fieldset key={l.id} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
      <legend className="pt-2 font-semibold">{l.productName} · {l.locationName} · {l.diff! > 0 ? '+' : ''}{l.diff} {l.baseUnitName}</legend>
      <label className="flex flex-col gap-1 text-sm font-semibold">Nguyên nhân<select {...register(`lines.${i}.reason`)} className={input}>
        {(l.diff! < 0 ? ['unknown', 'unrecorded_sale', 'loss', 'other'] as const : ['unrecorded_receipt', 'undelivered_sale', 'other'] as const).map(r => <option key={r} value={r}>{labels[r]}</option>)}</select></label>
      {l.diff! > 0 && <><label className="flex flex-col gap-1 text-sm font-semibold">Giá vốn / {l.baseUnitName} (đ)<input type="number" min="0" step="0.0001" inputMode="decimal" placeholder="Để trống: giá lô gần nhất" aria-invalid={!!errors.lines?.[i]?.adjustUnitCost} aria-describedby={errors.lines?.[i]?.adjustUnitCost ? `count-cost-error-${l.id}` : undefined} {...register(`lines.${i}.adjustUnitCost`, { setValueAs: v => v === '' ? '' : Number(v) })} className={input} />
        {errors.lines?.[i]?.adjustUnitCost && <span id={`count-cost-error-${l.id}`} className="text-bad">{errors.lines[i]?.adjustUnitCost?.message}</span>}</label>
        {l.trackExpiry && <label className="flex flex-col gap-1 text-sm font-semibold">Hạn dùng lô điều chỉnh<input type="date" {...register(`lines.${i}.adjustExpiryDate`)} className={input} /></label>}</>}
    </fieldset> })}
    {changed.length > 25 && <nav aria-label="Trang duyệt chênh lệch" className="flex flex-wrap items-center justify-between gap-3"><button type="button" disabled={page === 0} onClick={() => setPage(p => p - 1)} className="min-h-11 px-3 font-semibold disabled:opacity-60">Trang trước</button><span>Trang {page + 1}/{Math.ceil(changed.length / 25)}</span><button type="button" disabled={(page + 1) * 25 >= changed.length} onClick={() => setPage(p => p + 1)} className="min-h-11 px-3 font-semibold disabled:opacity-60">Trang sau</button></nav>}
    {changed.length > 0 && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} className="size-5 accent-brand-600" />Đã kiểm tra nguyên nhân của {changed.length} dòng chênh lệch</label>}
    {approve.isError && <p role="alert" className="font-semibold text-bad">{approve.error.message}</p>}
    <button disabled={approve.isPending || (changed.length > 0 && !reviewed)} className="min-h-14 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{approve.isPending ? 'Đang duyệt…' : changed.length ? 'Lưu nguyên nhân và điều chỉnh tồn' : 'Duyệt và đóng phiếu'}</button>
  </form>
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { useLocations } from '../../catalog/hooks/useLocations'
import { useCountCategories, useCreateStockCount } from '../hooks/useStockCounts'
import { createStockCountSchema, type CreateStockCountValues } from '../schemas/stockCountSchema'

const input = 'min-h-12 w-full rounded-lg border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-2 focus:outline-brand-500/40'
// UC-09: kiểm theo vị trí, nhóm hàng, gợi ý hoặc toàn bộ; không cho nhập số tồn hệ thống.
export function StockCountCreatePage() {
  const locations = useLocations()
  const categories = useCountCategories()
  const create = useCreateStockCount()
  const navigate = useNavigate()
  const { register, control, handleSubmit, formState: { errors } } = useForm<CreateStockCountValues>({ resolver: zodResolver(createStockCountSchema), defaultValues: { scopeType: 'location', locationId: 0, categoryId: 0, note: '' } })
  const scope = useWatch({ control, name: 'scopeType' })
  const submit = (v: CreateStockCountValues) => create.mutate({ scopeType: v.scopeType, locationId: v.locationId || null, categoryId: v.scopeType === 'category' ? v.categoryId : null, note: v.note.trim() || null }, { onSuccess: c => { void navigate(`/kiem-ke/${c.id}`) } })
  return <div className="mx-auto flex max-w-2xl flex-col gap-4">
    <Link to="/kiem-ke" className="flex min-h-11 items-center font-semibold text-brand-700">Về danh sách kiểm kê</Link>
    <h1 className="text-2xl font-bold">Tạo phiếu kiểm kê</h1>
    <p className="text-ink-muted">Số tồn hệ thống được giữ kín trong lúc đếm. Phiếu chỉ làm thay đổi tồn sau khi chủ tiệm duyệt.</p>
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <label className="flex flex-col gap-1 font-semibold">Phạm vi<select {...register('scopeType')} className={input}>
        <option value="location">Theo vị trí</option><option value="category">Theo nhóm hàng</option><option value="suggested">Cần kiểm kê hoặc quá kỳ kiểm</option><option value="full">Toàn bộ sản phẩm</option></select></label>
      <label className="flex flex-col gap-1 font-semibold">{scope === 'location' ? 'Vị trí cần đếm' : 'Giới hạn vị trí (không bắt buộc)'}
        <select {...register('locationId', { valueAsNumber: true })} className={input} aria-invalid={!!errors.locationId}>
          <option value="0">{scope === 'location' ? 'Chọn vị trí' : 'Mọi vị trí đang dùng'}</option>{locations.data?.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      {errors.locationId && <p role="alert" className="text-bad">{errors.locationId.message}</p>}
      {scope === 'category' && <label className="flex flex-col gap-1 font-semibold">Nhóm hàng<select {...register('categoryId', { valueAsNumber: true })} className={input} aria-invalid={!!errors.categoryId}><option value="0">Chọn nhóm hàng</option>{categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      {errors.categoryId && <p role="alert" className="text-bad">{errors.categoryId.message}</p>}
      <label className="flex flex-col gap-1 font-semibold">Ghi chú<textarea {...register('note')} maxLength={500} className={`${input} py-3`} rows={3} /></label>
      {locations.isPending && <p role="status">Đang tải vị trí…</p>}
      {(locations.isError || categories.isError) && <p role="alert" className="text-bad">Không tải được danh mục. Hãy tải lại trang.</p>}
      {create.isError && <p role="alert" className="font-semibold text-bad">{create.error.message}</p>}
      <button disabled={create.isPending || locations.isPending || (scope === 'category' && categories.isPending)} className="min-h-14 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{create.isPending ? 'Đang tạo phiếu…' : 'Tạo phiếu và bắt đầu đếm'}</button>
    </form>
  </div>
}

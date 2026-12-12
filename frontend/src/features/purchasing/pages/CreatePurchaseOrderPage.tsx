import { zodResolver } from '@hookform/resolvers/zod'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { Link, useBeforeUnload, useBlocker, useLocation } from 'react-router'
import { z } from 'zod'
import { getProduct, searchProducts, type ProductResponse } from '../../../api/catalog'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useConfirmation } from '../hooks/useConfirmation'
import { action, control, layout, panel, primary, useOrders, useSelection, useSuppliers } from '../hooks/usePurchaseOrders'

const schema = z.object({
  supplier: z.string().min(1, 'Chọn nhà cung cấp.'),
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự.'),
  lines: z.array(z.object({
    productId: z.number(), unitId: z.number(), factor: z.number(),
    qty: z.string().regex(/^\d+$/).refine(v => Number(v) > 0),
  }).refine(l => Number(l.qty) * l.factor <= 2147483647, { path: ['qty'] })).min(1).max(100),
})
type Draft = z.infer<typeof schema>
type Line = Draft['lines'][number]
const base = (p?: ProductResponse) => p?.units.find(u => u.isActive && u.isBase)
function useProducts(owner: number, ids: number[]) {
  return useQueries({ queries: ids.map(id => ({
    queryKey: ['order-product', owner, id],
    queryFn: ({ signal }: { signal: AbortSignal }) => getProduct(id, signal),
    staleTime: 30000,
  })) })
}

export function CreatePurchaseOrderPage() {
  const user = useAuthStore(s => s.session?.user)
  return user?.role === 'owner' ? <Editor key={user.id} owner={user.id} /> : <p role="alert">Chỉ chủ tiệm được lập phiếu đặt.</p>
}

function Search({ owner, add }: { owner: number; add: (line: Line) => void }) {
  const [term, set] = useState('')
  const keyword = term.trim()
  const search = useQuery({
    queryKey: ['order-search', owner, keyword], enabled: !!keyword,
    queryFn: ({ signal }) => searchProducts({ keyword, status: 'active', pageSize: 10 }, signal),
  })
  const products = useProducts(owner, search.data?.items.map(p => p.id) ?? [])
  return <div className="space-y-2">
    <label className="font-semibold">Thêm mặt hàng
      <input className={control} type="search" placeholder="Tìm theo tên hàng" value={term} onChange={e => set(e.target.value)} />
    </label>
    {keyword && <>
      {search.isPending && <p role="status">Đang tìm…</p>}
      {search.isError && <button className={action} onClick={() => void search.refetch()}>Thử tìm lại</button>}
      {search.data?.totalCount === 0 && <p role="status">Không tìm thấy mặt hàng đang bán.</p>}
      {!!products.length && <ul className={panel}>{products.map((q, i) => {
        const p = q.data
        const b = base(p)
        const u = p?.units.find(unit => unit.isActive && unit.isDefaultPurchase) ?? b
        return <li key={search.data?.items[i]?.id}>
          {!p ? <p className="p-3">{q.isError ? <button className={action} onClick={() => void q.refetch()}>Tải lại quy cách</button> : 'Đang tải quy cách…'}</p>
            : !u || !b || p.status !== 'active' ? <p className="p-3">{p.name} · Chưa thể đặt</p>
            : <button className="min-h-12 w-full p-3 text-left hover:bg-brand-50" onClick={() => {
              add({ productId: p.id, unitId: u.id, factor: u.factor, qty: '' })
              set('')
            }}><strong>{p.name}</strong> · #{p.id} · 1 {u.name} = {u.factor} {b.name}</button>}
        </li>
      })}</ul>}
      {(search.data?.totalCount ?? 0) > products.length && <p>Nhập thêm ký tự để thu hẹp kết quả.</p>}
    </>}
  </div>
}

function Outstanding({ owner, supplier }: { owner: number; supplier: string }) {
  const ordered = useOrders(owner, 1, supplier, 'ordered')
  const partial = useOrders(owner, 1, supplier, 'partial')
  const count = (ordered.data?.totalCount ?? 0) + (partial.data?.totalCount ?? 0)
  if (ordered.isError || partial.isError || ordered.isPaused || partial.isPaused) return <p className="text-warn">Chưa kiểm tra được phiếu đang đặt.</p>
  if (!ordered.data || !partial.data) return <p role="status">Đang kiểm tra phiếu đang đặt…</p>
  return count ? <p className="text-warn" role="status">
    Có {count} phiếu chưa nhận đủ của nhà cung cấp này. Số lượng đặt chưa trừ hàng đang chờ.
    {' '}<Link className="inline-block py-3 font-semibold underline" target="_blank" rel="noopener" to={'/dat-hang?supplierId=' + supplier}>Xem phiếu ở tab mới</Link>
  </p> : null
}

function Editor({ owner }: { owner: number }) {
  const location = useLocation()
  const selected = useSelection(s => s.items)
  const seed = location.state?.selected ? selected : []
  const c = useConfirmation(owner)
  const [review, setReview] = useState(!!c.pending)
  const [initial] = useState<Draft>(() => {
    const first = seed[0]?.supplierId
    const common = first && seed.every(i => i.supplierId === first && i.supplierStatus === 'active')
    return {
      supplier: c.pending ? String(c.pending.supplierId) : common ? String(first) : '',
      note: c.pending?.note ?? '',
      lines: c.pending?.lines.map(l => ({ ...l, qty: String(l.qty) })) ??
        seed.map(i => ({ productId: i.productId, unitId: i.unitId!, factor: i.factor!, qty: i.suggestedQty! })),
    }
  })
  const { control: form, register, handleSubmit, setFocus, setValue, formState: { errors, isDirty } } =
    useForm<Draft>({ resolver: zodResolver(schema), defaultValues: initial })
  const { fields, append, remove } = useFieldArray({ control: form, name: 'lines' })
  const lines = useWatch({ control: form, name: 'lines' })
  const supplier = useWatch({ control: form, name: 'supplier' })
  const note = useWatch({ control: form, name: 'note' })
  const providers = useSuppliers(owner)
  const provider = providers.data?.find(p => String(p.id) === supplier && p.isActive)
  const products = useProducts(owner, fields.map(l => l.productId))
  const heading = useRef<HTMLHeadingElement>(null)
  const searchBox = useRef<HTMLDivElement>(null)
  const dirty = isDirty || c.busy || !!c.pending
  useBlocker(() => dirty && !c.saved.current && useAuthStore.getState().session?.user.id === owner &&
    !window.confirm('Rời trang lập phiếu? Bạn sẽ mất các chỉnh sửa chưa lưu.'))
  useBeforeUnload(e => {
    if (dirty && !c.saved.current) { e.preventDefault(); e.returnValue = true }
  })
  useEffect(() => { heading.current?.focus() }, [review])
  function add(line: Line) {
    const index = lines.findIndex(l => l.productId === line.productId)
    if (index >= 0) document.getElementById('amount-' + line.productId)?.focus()
    else if (lines.length < 100) append(line, { focusName: `lines.${lines.length}.qty` })
  }
  const invalidIndex = lines.findIndex((l, i) => {
    const p = products[i]?.data
    return p?.status !== 'active' || !base(p) || !p.units.some(u => u.isActive && u.id === l.unitId && u.factor === l.factor)
  })
  const valid = !!provider && lines.length > 0 && invalidIndex < 0
  const submit = (unsafe = false) => c.send({
    supplierId: Number(supplier), note: note.trim() || null,
    lines: lines.map(l => ({ ...l, qty: Number(l.qty) })),
  }, unsafe)
  function edit() { c.edit(); setReview(false) }
  const providerField = register('supplier')
  return <div className={layout} onKeyDown={e => {
    if (e.key === 'Escape' && review && !c.busy && !c.pending) edit()
  }}>
    <h1 className="scroll-mt-32 text-2xl font-bold" ref={heading} tabIndex={-1}>{review ? 'Xem lại phiếu đặt hàng' : 'Lập phiếu đặt hàng'}</h1>
    {review ? <p className="text-lg font-semibold">{provider?.name ?? 'Nhà cung cấp #' + supplier} · {lines.length} mặt hàng</p>
      : <>
        <label className="block font-semibold">Nhà cung cấp
          <select {...providerField} value={supplier} className={control} aria-invalid={!!errors.supplier} onChange={e => {
            if (supplier && lines.length && !window.confirm('Giữ các mặt hàng đã chọn cho nhà cung cấp mới?')) return
            void providerField.onChange(e)
          }}>
            <option value="">Chọn nhà cung cấp</option>
            {providers.data?.filter(p => p.isActive).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {errors.supplier && <p role="alert" className="text-bad">{errors.supplier.message}</p>}
      </>}
    {providers.isError && <button className={action} onClick={() => void providers.refetch()}>Tải lại nhà cung cấp</button>}
    {supplier && providers.data && !provider && <p className="text-bad">Nhà cung cấp ngừng hoạt động. Hãy chọn lại.</p>}
    {supplier && <Outstanding owner={owner} supplier={supplier} />}
    {!review && <div ref={searchBox}>
      {lines.length < 100 ? <Search owner={owner} add={add} /> : <p role="status">Đã đủ 100 dòng. Bỏ bớt hàng để thêm dòng mới.</p>}
    </div>}
    {!lines.length ? <p className="text-ink-muted">Tìm và thêm ít nhất một mặt hàng để đặt.</p> :
      <ol className={panel}>{fields.map((field, i) => {
        const l = lines[i] ?? field
        const q = products[i]
        const p = q?.data
        const name = p?.name ?? seed.find(s => s.productId === l.productId)?.productName ?? 'Hàng #' + l.productId
        const unit = p?.units.find(u => u.id === l.unitId && u.isActive && u.factor === l.factor)
        const b = base(p)
        const converted = Number(l.qty) * l.factor
        const bad = !!errors.lines?.[i]?.qty
        return <li key={field.id} id={'row-' + i} tabIndex={-1} className="scroll-mt-32 space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">{i + 1}. {name} <span className="font-normal text-ink-muted">#{l.productId}</span></h2>
            {!review && <button className="min-h-12 px-2 font-semibold text-bad" aria-label={'Bỏ ' + name} onClick={() => {
              remove(i)
              requestAnimationFrame(() => {
                if (lines.length === 1) searchBox.current?.querySelector('input')?.focus()
                else setFocus(`lines.${Math.min(i, lines.length - 2)}.qty`)
              })
            }}>Bỏ</button>}
          </div>
          {q?.isError && <button className={action} onClick={() => void q.refetch()}>Tải lại mặt hàng</button>}
          {p && (!b || p.status !== 'active' || !unit) && <p className="text-bad">Hàng hoặc quy cách đã thay đổi. Kiểm tra lại dòng này.</p>}
          {p?.defaultSupplierId && String(p.defaultSupplierId) !== supplier && <p className="text-warn">Nhà cung cấp mặc định là {p.defaultSupplierName}.</p>}
          {review ? <p><strong>{l.qty} {unit?.name ?? 'đơn vị #' + l.unitId}</strong> · Hệ số {l.factor}</p>
            : p && <div className="grid gap-2 sm:grid-cols-2">
              <label className="min-w-0">Đơn vị
                <select aria-label={'Đơn vị ' + name} className={control} value={unit?.id ?? ''} onChange={e => {
                  const u = p.units.find(a => a.id === Number(e.target.value))
                  if (!u) return
                  setValue(`lines.${i}.unitId`, u.id, { shouldDirty: true })
                  setValue(`lines.${i}.factor`, u.factor, { shouldDirty: true })
                  setValue(`lines.${i}.qty`, '', { shouldDirty: true })
                  requestAnimationFrame(() => setFocus(`lines.${i}.qty`))
                }}>
                  {!unit && <option value="">Chọn lại quy cách</option>}
                  {p.units.filter(u => u.isActive).map(u => <option key={u.id} value={u.id}>{u.name} · {u.factor} {b?.name}</option>)}
                </select>
              </label>
              <label className="min-w-0">Số lượng
                <input id={'amount-' + l.productId} className={control} type="text" inputMode="numeric" aria-label={'Số lượng ' + name}
                  aria-invalid={bad} aria-describedby={bad ? 'qty-' + i : undefined} {...register(`lines.${i}.qty`)} />
              </label>
            </div>}
          {bad ? <p id={'qty-' + i} role="alert" className="text-bad">Nhập số nguyên từ 1 đến {Math.floor(2147483647 / l.factor)}.</p>
            : b && /^\d+$/.test(l.qty) && converted > 0 && converted <= 2147483647 &&
              <p className="font-semibold text-brand-700">Quy đổi {converted} {b.name}</p>}
        </li>
      })}</ol>}
    {review ? note.trim() && <p className="whitespace-pre-wrap"><strong>Ghi chú nội bộ</strong><br />{note.trim()}</p>
      : <label className="block font-semibold">Ghi chú nội bộ
        <textarea className={control} rows={2} aria-invalid={!!errors.note} {...register('note')} />
        {errors.note && <span className="text-bad" role="alert">{errors.note.message}</span>}
      </label>}
    {c.error && <p className="text-bad" role="alert">{c.error}</p>}
    {c.warning && <p className="text-warn" role="alert">Không thể lưu yêu cầu trong tab này. Nếu mất phản hồi, kiểm tra danh sách phiếu trước khi đặt lại.</p>}
    {!c.pending && !valid && lines.length > 0 && <p role="status" className="text-warn">
      {providers.isFetching || products.some(q => q.isFetching) ? 'Đang kiểm tra danh mục…'
        : !provider ? 'Chọn nhà cung cấp đang hoạt động.' : 'Kiểm tra lại mặt hàng ở dòng ' + (invalidIndex + 1) + '.'}
    </p>}
    {c.pending && <p role="alert" className="text-warn">{c.lookup.isFetching ? 'Đang tra cứu phiếu…'
      : c.missing ? 'Chưa tìm thấy phiếu. Thử lại sẽ dùng đúng yêu cầu trước.' : 'Chưa rõ kết quả đặt hàng. Hãy kiểm tra kết nối và tra cứu lại.'}</p>}
    <div className="flex flex-wrap justify-end gap-3">
      {!review ? <button className={primary} disabled={!lines.length} onClick={handleSubmit(() => {
        if (valid) setReview(true)
        else if (!provider) setFocus('supplier')
        else document.getElementById('row-' + invalidIndex)?.focus()
      })}>Xem lại</button>
        : <>
          {!c.pending && <button className={action} disabled={c.busy} onClick={edit}>Sửa lại</button>}
          {c.pending && <button className={action} disabled={c.lookup.isFetching || c.busy} onClick={() => void c.lookup.refetch()}>Tra cứu lại</button>}
          {(!c.pending || c.missing) && <button className={primary} disabled={c.busy || (c.pending ? c.lookup.isFetching : !valid)}
            onClick={() => submit(c.warning)}>{c.busy ? 'Đang xác nhận…' : c.warning ? 'Vẫn gửi phiếu' : c.pending ? 'Thử lại' : 'Xác nhận đặt hàng'}</button>}
        </>}
    </div>
  </div>
}

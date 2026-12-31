import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { request } from '../../../api/client'
import { input, primary, secondary, titles, useReferences, useRefreshCatalog, type Group, type Reference } from '../catalogAdmin'

function Editor({ group, row, close }: { group: Group; row?: Reference; close: (saved?: boolean) => void }) {
  const refresh = useRefreshCatalog()
  const title = titles[group]
  const supplier = row && 'phone' in row ? row : undefined
  const location = row && 'type' in row ? row : undefined
  const [kind, setKind] = useState(location?.type ?? 'storage')
  const [main, setMain] = useState(location?.isDefaultSale ?? false)
  const fixed = main || !!location?.stockQty
  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const text = (key: string) => String(form.get(key) ?? '').trim() || null
      const body = { name: text('name'), ...(row && { isActive: fixed || form.has('isActive') }),
        ...(group === 'categories' && { sortOrder: Number(form.get('sortOrder')) }),
        ...(group === 'suppliers' && { phone: text('phone'), zalo: text('zalo'), note: text('note') }),
        ...(group === 'locations' && { type: kind, ...(row && { isDefaultSale: main }) }) }
      await request('/api/' + group + (row ? '/' + row.id : ''), { method: row ? 'PUT' : 'POST', body })
    },
    onSuccess: () => { refresh(); close(true) },
  })
  return <form onSubmit={e => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)) }}>
    <fieldset disabled={save.isPending} className="grid min-w-0 gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2">
      <h2 className="text-xl font-bold sm:col-span-2">{row ? 'Sửa' : 'Thêm'} {title}</h2>
      <label className="grid gap-1 font-semibold">Tên {title}<input required className={input} name="name" defaultValue={row?.name} maxLength={group === 'suppliers' ? 150 : 100} /></label>
      {group === 'categories' && <label>Thứ tự hiển thị<input className={input} name="sortOrder" type="number" required min={0} max={32767} defaultValue={row && 'sortOrder' in row ? row.sortOrder : 0} /></label>}
      {group === 'suppliers' && <>
        <label>Điện thoại<input name="phone" type="tel" maxLength={15} pattern="[0-9+]{8,15}" className={input} defaultValue={supplier?.phone ?? ''} /></label>
        <label>Zalo<input name="zalo" maxLength={30} className={input} defaultValue={supplier?.zalo ?? ''} /></label>
        <label>Ghi chú giao hàng<textarea name="note" maxLength={500} className={input + ' py-2'} defaultValue={supplier?.note ?? ''} /></label>
      </>}
      {group === 'locations' && <>
        <label>Loại vị trí<select className={input} disabled={main} value={kind} onChange={e => setKind(e.target.value === 'shelf' ? 'shelf' : 'storage')}>
          <option value="storage">Kho</option><option value="shelf">Kệ bán</option></select></label>
        {row && kind === 'shelf' && <label className="flex min-h-12 items-center gap-2"><input type="checkbox" checked={main} disabled={location?.isDefaultSale} onChange={e => setMain(e.target.checked)} />Kệ bán mặc định</label>}
        {fixed && <p className="text-sm text-ink-muted sm:col-span-2">{main ? 'Muốn ngừng dùng, hãy chọn kệ khác làm mặc định trước.' : 'Chuyển hết hàng ra trước khi ngừng dùng vị trí.'}</p>}
      </>}
      {row && !fixed && <label className="flex min-h-12 items-center gap-2"><input name="isActive" type="checkbox" defaultChecked={row.isActive} />Đang sử dụng</label>}
      {save.isError && <p role="alert" className="text-bad sm:col-span-2">{save.error.message}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><button className={secondary} type="button" onClick={() => close()}>Hủy</button>
        <button className={primary}>Lưu {title}</button></div>
    </fieldset>
  </form>
}

export function ReferenceList({ group }: { group: Group }) {
  const list = useReferences<Reference>(group)
  const [edit, setEdit] = useState<Reference | null>()
  const [query, setQuery] = useState('')
  const [saved, setSaved] = useState(false)
  if (edit !== undefined) return <Editor group={group} row={edit ?? undefined} close={ok => {
    setEdit(undefined); setSaved(!!ok); if (ok) setQuery('')
  }} />
  const rows = list.data?.filter(row => [row.name, ...('phone' in row ? [row.phone, row.zalo] : [])].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className="flex flex-wrap gap-3">
      <label className="relative min-w-0 flex-1 basis-56"><Search className="absolute left-3 top-3.5 text-ink-muted" size={20} />
        <input type="search" className={input + ' pl-10'} placeholder={'Tìm ' + titles[group]} aria-label={'Tìm ' + titles[group]} value={query} onChange={e => setQuery(e.target.value)} /></label>
      <button className={primary} onClick={() => setEdit(null)}><Plus size={18} />Thêm {titles[group]}</button>
    </div>
    {saved && <p role="status" className="text-ok">Đã lưu {titles[group]}.</p>}
    {list.isPending ? <p>Đang tải…</p> : list.isError ? <p role="alert">{list.error.message}</p> :
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {!rows?.length && <p className="p-6 text-ink-muted">Không có {titles[group]} phù hợp.</p>}
        {rows?.map(row => <button key={row.id} onClick={() => setEdit(row)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-brand-50">
          <span className="min-w-0 flex-1 break-words"><strong>{row.name}</strong>
            <span className="block text-sm text-ink-muted">{'type' in row ? [(row.type === 'shelf' ? 'Kệ bán' : 'Kho'), row.isDefaultSale && 'Mặc định', 'Tồn ' + row.stockQty].filter(Boolean).join(' · ')
              : 'phone' in row ? [row.phone, row.zalo && 'Zalo ' + row.zalo, row.note].filter(Boolean).join(' · ') : row.productCount + ' sản phẩm'}</span>
          </span>
          {!row.isActive && <span className="text-sm text-warn">Ngừng dùng</span>}<ChevronRight size={19} />
        </button>)}
      </div>}
  </>
}

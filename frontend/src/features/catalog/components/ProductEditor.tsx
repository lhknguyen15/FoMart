import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, ScanBarcode } from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { request } from '../../../api/client'
import { ApiError } from '../../../api/types'
import type { ProductResponse, ProductUnitResponse, SupplierResponse } from '../../../api/catalog'
import { ScanPanel } from '../../../components/ui/ScanPanel'
import { formatMoney } from '../../../lib/format'
import { normalizeBarcode } from '../../../lib/barcode'
import { productKeys, useProduct } from '../hooks/useProducts'
import { input, primary, secondary, readUnit, saveProduct, useRefreshCatalog, useReferences, type Category } from '../catalogAdmin'

const card = 'grid min-w-0 gap-4 rounded-2xl border border-line bg-surface p-5'
const label = 'grid min-w-0 gap-1.5 font-semibold'
const check = 'flex min-h-12 items-center gap-2'

function UnitFields({ unit, base = false, reset, code = '' }: { unit?: ProductUnitResponse; base?: boolean; reset: () => void; code?: string }) {
  const [barcode, setBarcode] = useState(unit?.barcode ?? code)
  const [scan, setScan] = useState(false)
  return <>
    <label className={label}>Tên đơn vị<input className={input} name="unitName" maxLength={30} required defaultValue={unit?.name} placeholder="Chai, hộp, lốc…" /></label>
    <label className={label}>Hệ số quy đổi<input className={input} name="factor" type="number" required min={1} max={2147483647}
      defaultValue={unit?.factor ?? 1} readOnly={base || unit?.hasTransactions} /></label>
    {unit?.hasTransactions && !base && <p className="text-sm text-ink-muted sm:col-span-2">Đã phát sinh giao dịch nên không thể đổi hệ số.</p>}
    <label className={label}>Giá bán (đ)<input type="number" className={input} name="salePrice" min={0} max={1000000000} required defaultValue={unit?.salePrice} /></label>
    <div className={label}><label htmlFor="item-barcode">Mã vạch</label>
      <div className="flex gap-2"><input id="item-barcode" className={input} name="barcode" value={barcode} maxLength={32} onChange={e => setBarcode(e.target.value)} />
        <button type="button" aria-expanded={scan} className={secondary} onClick={() => setScan(!scan)} aria-label="Quét mã vạch"><ScanBarcode /></button></div>
    </div>
    {scan && <div className="sm:col-span-2"><ScanPanel onCode={code => { reset(); setBarcode(normalizeBarcode(code)); setScan(false) }} /></div>}
    {!base && unit && <label className={check}><input type="checkbox" name="unitActive" defaultChecked={unit.isActive} />Đang sử dụng</label>}
    {(!base || unit) && <label className={check}><input type="checkbox" name="isDefaultPurchase" defaultChecked={unit?.isDefaultPurchase} />Đơn vị nhập mặc định</label>}
  </>
}

function ProductForm({ current, close, code }: { current?: ProductResponse; close: (saved?: boolean) => void; code?: string }) {
  const groups = useReferences<Category>('categories')
  const suppliers = useReferences<SupplierResponse>('suppliers')
  const refresh = useRefreshCatalog()
  const save = useMutation({ mutationFn: (form: FormData) => saveProduct(form, current),
    onSuccess: () => { refresh(); close(true) } })
  if (groups.isError || suppliers.isError) return <p role="alert">Không tải được nhóm hàng hoặc nhà cung cấp. Hãy mở lại biểu mẫu.</p>
  if (!groups.data || !suppliers.data) return <p role="status">Đang tải danh mục…</p>
  return <form onSubmit={e => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)) }}>
    <fieldset disabled={save.isPending} className={card + ' sm:grid-cols-2'}>
      <h2 className="text-lg font-bold sm:col-span-2">Thông tin sản phẩm</h2>
      <label className={label}>Tên sản phẩm<input className={input} required maxLength={200} name="name" defaultValue={current?.name} /></label>
      <label className={label}>Nhóm hàng<select name="categoryId" className={input} defaultValue={current?.categoryId ?? ''}>
        <option value="">Chưa phân nhóm</option>
        {groups.data.filter(g => g.isActive || g.id === current?.categoryId).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select></label>
      <label className={label}>Nhà cung cấp mặc định<select name="defaultSupplierId" className={input} defaultValue={current?.defaultSupplierId ?? ''}>
        <option value="">Chưa chọn</option>
        {suppliers.data.filter(s => s.isActive || s.id === current?.defaultSupplierId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      <label className={check}><input type="checkbox" name="trackExpiry" defaultChecked={current?.trackExpiry} />Quản lý hạn dùng</label>
      <label className={label}>Tồn tối thiểu<input type="number" name="minStock" min={0} max={2147483647} required className={input} defaultValue={current?.minStock ?? 0} /></label>
      <label className={label}>Tối thiểu trên kệ<input type="number" name="minShelfStock" min={0} max={2147483647} required className={input} defaultValue={current?.minShelfStock ?? 0} /></label>
      {current ? <label className={label}>Trạng thái<select name="status" className={input} defaultValue={current.status}>
        {current.status === 'incomplete' ? <option value="incomplete">Chờ duyệt giá trong Tồn kho</option> : <option value="active">Đang bán</option>}
        <option value="inactive">Ngừng bán</option>
      </select></label> : <>
        <h2 className="border-t border-line pt-4 text-lg font-bold sm:col-span-2">Đơn vị cơ sở</h2>
        <UnitFields base reset={save.reset} code={code} />
        <p className="text-sm text-ink-muted sm:col-span-2">Sau khi lưu, mở sản phẩm để thêm đơn vị lớn hơn.</p>
      </>}
      {save.isError && <p role="alert" className="text-bad sm:col-span-2">{save.error.message}</p>}
      <div className="flex justify-end sm:col-span-2"><button className={primary}>Lưu sản phẩm</button></div>
    </fieldset>
  </form>
}

function UnitEditor({ product, unit, close }: { product: ProductResponse; unit?: ProductUnitResponse; close: (saved?: boolean) => void }) {
  const refresh = useRefreshCatalog()
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: async ({ data, confirmed }: { data: FormData; confirmed: boolean }) =>
      (await request<ProductResponse>('/api/products/' + product.id + '/units' + (unit ? '/' + unit.id : ''),
        { method: unit ? 'PUT' : 'POST', body: { ...readUnit(data, unit), confirmPriceWarning: confirmed } })).dataResponse,
    onSuccess: data => { client.setQueryData(productKeys.detail(data.id), data); refresh(); close(true) },
  })
  const warning = save.error instanceof ApiError && save.error.status === 409 && save.error.message.includes('ConfirmPriceWarning')
  return <form onChange={() => save.reset()} onSubmit={e => {
    e.preventDefault()
    save.mutate({ data: new FormData(e.currentTarget), confirmed: warning })
  }}>
    <fieldset className={card + ' sm:grid-cols-2'} disabled={save.isPending}>
      <h2 className="text-lg font-bold sm:col-span-2">{unit ? 'Sửa đơn vị' : 'Thêm đơn vị'}</h2>
      <UnitFields unit={unit} base={unit?.isBase} reset={save.reset} />
      {save.isError && <p role="alert" className="text-bad sm:col-span-2">{save.error.message.split('Gửi lại với')[0]}</p>}
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        <button type="button" onClick={() => close()} className={secondary}>Hủy</button>
        <button className={primary}>{warning ? 'Xác nhận giá và lưu' : 'Lưu đơn vị'}</button>
      </div>
    </fieldset>
  </form>
}

function Units({ product }: { product: ProductResponse }) {
  const [edit, setEdit] = useState<ProductUnitResponse | null>()
  const [saved, setSaved] = useState(false)
  if (edit !== undefined) return <UnitEditor product={product} unit={edit ?? undefined} close={ok => { setEdit(undefined); setSaved(!!ok) }} />
  return <section className={card}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Đơn vị và giá bán</h2>
      <button className={secondary} onClick={() => setEdit(null)}><Plus size={18} />Thêm đơn vị</button></div>
    {saved && <p role="status" className="text-ok">Đã lưu đơn vị.</p>}
    {product.units.map(u => <button key={u.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-left hover:text-brand-700" onClick={() => setEdit(u)}>
      <span><strong>{u.name}</strong> · {u.isBase ? 'Cơ sở' : '× ' + u.factor}{u.isDefaultPurchase && ' · Nhập mặc định'}{!u.isActive && ' · Ngừng dùng'}
        <span className="block text-sm text-ink-muted">{u.barcode ?? 'Không có mã vạch'}</span></span>
      <strong>{formatMoney(u.salePrice)} · Sửa</strong>
    </button>)}
  </section>
}

function Existing({ id, close }: { id: number; close: (saved?: boolean) => void }) {
  const product = useProduct(id)
  const [units, setUnits] = useState(false)
  if (product.isPending) return <p>Đang tải sản phẩm…</p>
  if (product.isError) return <p role="alert">{product.error.message}</p>
  const data = product.data
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">{data.name}</h2>
      <button className={secondary} onClick={() => setUnits(!units)}>{units ? 'Thông tin sản phẩm' : 'Đơn vị và giá bán'}</button>
    </div>
    <div hidden={units}><ProductForm current={data} close={close} /></div>
    <div hidden={!units}><Units product={data} /></div>
    {data.stocks.length > 0 && <section className={card}>
      <h2 className="font-bold">Tồn theo vị trí · {data.units.find(u => u.isBase)?.name}</h2>
      <ResponsiveContainer width="100%" height={Math.max(100, data.stocks.length * 44)}>
        <BarChart data={data.stocks} layout="vertical" margin={{ right: 25 }}>
          <XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="locationName" width={94} fontSize={12} />
          <Tooltip /><Bar dataKey="qty" name="Tồn" maxBarSize={22} radius={4}>
            {data.stocks.map(s => <Cell key={s.locationId} fill={s.qty < 0 ? '#c0392b' : '#0f6b54'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="text-sm">{data.stocks.map(s => s.locationName + ' ' + s.qty).join(' · ')}</p>
    </section>}
  </>
}

export function ProductEditor({ id, close, code }: { id: number | null; close: (saved?: boolean) => void; code: string }) {
  return <div className="grid min-w-0 gap-4">
    <button className={secondary + ' justify-self-start'} onClick={() => close()}><ArrowLeft size={18} />Danh sách sản phẩm</button>
    {id ? <Existing id={id} close={close} /> : <ProductForm close={close} code={code} />}
  </div>
}

import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Box1, Category2, Truck, Buildings } from 'iconsax-react'
import { ChevronDown, Download, FileSpreadsheet, FileText, Pencil, Plus, Search, ScanBarcode } from 'lucide-react'
import { ScanPanel } from '../../../components/ui/ScanPanel'
import { ApiError } from '../../../api/types'
import { normalizeBarcode } from '../../../lib/barcode'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { useAuthStore } from '../../../stores/useAuthStore'
import { formatMoney } from '../../../lib/format'
import { input, primary, secondary } from '../catalogAdmin'
import { ReferenceList } from '../components/ReferenceList'
import { useBarcodeLookup, useProductBrowse } from '../hooks/useProducts'

const ProductEditor = lazy(() => import('../components/ProductEditor').then(module => ({ default: module.ProductEditor })))

const tabs = [
  { id: 'products', title: 'Sản phẩm', Icon: Box1 },
  { id: 'categories', title: 'Nhóm hàng', Icon: Category2 },
  { id: 'suppliers', title: 'Nhà cung cấp', Icon: Truck },
  { id: 'locations', title: 'Vị trí kho', Icon: Buildings },
] as const
const option = 'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 font-semibold outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700'

function Downloads() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  async function run(pdf: boolean) {
    const controller = new AbortController()
    job.current = controller
    setBusy(true)
    setError('')
    try {
      if (pdf) await (await import('../priceList')).downloadPriceList(controller.signal)
      else await (await import('../../report/workbook')).downloadExcel('catalog', controller.signal)
    } catch {
      if (!controller.signal.aborted) setError('Chưa xuất được tệp. Kiểm tra dữ liệu và kết nối rồi thử lại.')
    } finally { setBusy(false) }
  }
  return <div>
    <Menu.Root>
      <Menu.Trigger disabled={busy} className={secondary}><Download size={18} />{busy ? 'Đang xuất…' : 'Xuất tệp'}<ChevronDown size={16} /></Menu.Trigger>
      <Menu.Portal><Menu.Content align="end" sideOffset={6} collisionPadding={12} className="z-50 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
        <Menu.Item className={option} onSelect={() => void run(false)}><FileSpreadsheet size={19} />Toàn bộ danh mục Excel</Menu.Item>
        <Menu.Item className={option} onSelect={() => void run(true)}><FileText size={19} />Bảng giá đang bán PDF</Menu.Item>
      </Menu.Content></Menu.Portal>
    </Menu.Root>
    {error && <p className="text-sm text-bad" role="alert">{error}</p>}
  </div>
}

function FindCode({ found }: { found: (id: number | null, code: string) => void }) {
  const lookup = useBarcodeLookup()
  const [error, setError] = useState('')
  const busy = useRef(false)
  async function scan(raw: string) {
    if (busy.current) return
    const code = normalizeBarcode(raw)
    busy.current = true
    try {
      const match = await lookup(code)
      found(match.productId, '')
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) found(null, code)
      else setError('Không tra được mã. Kiểm tra kết nối rồi quét lại.')
    } finally { busy.current = false }
  }
  return <div><ScanPanel onCode={code => void scan(code)} />{error && <p role="alert">{error}</p>}</div>
}

function Products() {
  const [scan, setScan] = useState(false)
  const [code, setCode] = useState('')
  const [keyword, setKeyword] = useState('')
  const [editing, setEditing] = useState<number | null>()
  const [saved, setSaved] = useState(false)
  const list = useProductBrowse({ keyword: keyword.trim() || undefined, pageSize: 30 })
  if (editing !== undefined) return <Suspense fallback={<p>Đang mở sản phẩm…</p>}><ProductEditor id={editing} code={code} close={ok => {
    setEditing(undefined); setCode(''); setSaved(!!ok); if (ok) setKeyword('')
  }} /></Suspense>
  const rows = list.data?.pages.flatMap(p => p.items) ?? []
  return <>
    <div className="flex flex-wrap gap-3">
      <label className="relative min-w-0 flex-1 basis-56"><Search size={20} className="absolute left-3 top-3.5 text-ink-muted" />
        <input aria-label="Tìm sản phẩm" placeholder="Tên sản phẩm hoặc mã vạch" type="search" maxLength={200}
          className={input + ' pl-10'} value={keyword} onChange={e => setKeyword(e.target.value)} /></label>
      <button className={secondary} aria-expanded={scan} onClick={() => setScan(!scan)}><ScanBarcode size={18} />Quét mã</button>
      <Downloads />
      <button className={primary} onClick={() => setEditing(null)}><Plus size={19} />Thêm sản phẩm</button>
    </div>
    {scan && <FindCode found={(id, barcode) => { setCode(barcode); setScan(false); setEditing(id) }} />}
    {saved && <p role="status" className="text-ok">Đã lưu sản phẩm.</p>}
    {list.isPending ? <p>Đang tải…</p> : list.isError ? <p role="alert">{list.error.message}</p> :
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between gap-2 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700">
          <span>{list.data.pages[0]?.totalCount} sản phẩm</span>
          <Link to="/cai-dat/cua-hang" className="underline">Sắp xếp nút bán nhanh</Link>
        </div>
        {!rows.length && <p className="p-6 text-ink-muted">Không có sản phẩm phù hợp.</p>}
        {rows.map(p => <button key={p.id} onClick={() => setEditing(p.id)}
          className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-line px-4 py-4 text-left hover:bg-brand-50 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_auto]">
          <span className="break-words"><strong>{p.name}</strong>
            <span className="block text-sm text-ink-muted">{[p.categoryName, p.baseBarcode ?? 'Không mã', p.status === 'inactive' ? 'Ngừng bán' : p.status === 'incomplete' ? 'Chờ duyệt' : null].filter(Boolean).join(' · ')}</span>
          </span>
          <span className="hidden text-sm text-ink-muted sm:block">Tồn {p.totalStock}</span>
          <span className="text-right tabular-nums"><strong>{formatMoney(p.baseSalePrice)}</strong><span className="block text-sm text-ink-muted">{p.baseUnitName}</span></span>
          <Pencil size={17} className="text-brand-700" />
        </button>)}
        {list.hasNextPage && <button className={secondary + ' m-3'} disabled={list.isFetching} onClick={() => void list.fetchNextPage()}>Xem thêm</button>}
      </div>}
  </>
}

export function CatalogPage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const [params, setParams] = useSearchParams()
  const group = tabs.find(t => t.id === params.get('tab'))?.id ?? 'products'
  if (!owner) return <p role="alert">Chỉ chủ tiệm được quản lý danh mục.</p>
  return <section className="mx-auto grid min-w-0 max-w-5xl gap-5">
    <h1 className="text-2xl font-bold">Danh mục</h1>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {tabs.map(({ id, title, Icon }) => <button key={id} aria-pressed={group === id}
        className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-2 text-sm font-semibold aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-700"
        onClick={() => setParams({ tab: id })}><Icon size={22} variant="Bulk" aria-hidden="true" />{title}</button>)}
    </div>
    {group === 'products' ? <Products /> : <ReferenceList key={group} group={group} />}
  </section>
}

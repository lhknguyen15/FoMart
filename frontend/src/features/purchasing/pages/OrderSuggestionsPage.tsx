import { ArrowClockwiseIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { primary, toggle, useSelection } from '../hooks/usePurchaseOrders'
import type { OrderSuggestion, OrderSuggestions } from '../../../api/purchasing'
import { formatDate, formatDateTime } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useOrderSuggestions } from '../hooks/useOrderSuggestions'

const button = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50'
const integer = new Intl.NumberFormat('vi-VN')
function quantity(value: string) {
  const [whole = '', fraction] = value.split('.')
  return integer.format(BigInt(whole)) + (fraction ? ',' + fraction : '')
}

export function OrderSuggestionsPage() {
  const user = useAuthStore(s => s.session?.user)
  const [params, setParams] = useSearchParams()
  const raw = params.get('page') ?? '1'
  const page = Number(raw)
  const go = (next: number) => setParams(next === 1 ? {} : { page: String(next) })

  if (user?.role !== 'owner') return <p role="alert">Chỉ chủ tiệm được xem gợi ý đặt hàng.</p>
  if (!/^\d+$/.test(raw) || page < 1 || page > 2147483647 || params.getAll('page').length > 1) {
    return <div className="space-y-3">
      <p role="alert">Số trang không hợp lệ.</p>
      <button className={button} onClick={() => go(1)}>Về trang 1</button>
    </div>
  }
  return <Suggestions ownerId={user.id} page={page} go={go} />
}

function Suggestions({ ownerId, page, go }: { ownerId: number; page: number; go: (page: number) => void }) {
  const { data, isFetching, isPaused, isError, refetch } = useOrderSuggestions(ownerId, page)
  const selection = useSelection(s => s.items)
  const count = selection.length
  const navigate = useNavigate()
  const heading = useRef<HTMLHeadingElement>(null)
  const previousPage = useRef(page)
  useEffect(() => {
    if (page === previousPage.current) return
    previousPage.current = page
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView?.({ block: 'start' })
  }, [page])
  const pages = data ? Math.ceil(data.totalCount / data.pageSize) : 0
  return (
    <div className="mx-auto max-w-2xl space-y-4 tabular-nums lg:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 ref={heading} tabIndex={-1} className="scroll-mt-32 text-2xl font-bold lg:scroll-mt-6">Gợi ý đặt hàng</h1>
        <button className={button} disabled={isFetching || isPaused} onClick={() => void refetch()}>
          <ArrowClockwiseIcon aria-hidden="true" size={20} weight="bold" />
          {isError && !data ? 'Thử lại' : 'Làm mới'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className={button} to="/dat-hang">Phiếu đặt</Link>
        <Link className={button} to="/dat-hang/tao">Lập thủ công</Link>
      </div>
      <p role="status" className={isFetching ? 'text-ink-muted' : 'sr-only'}>
        {isFetching ? data ? 'Đang cập nhật…' : 'Đang tải gợi ý…' : data && !isError && !isPaused ? `Đã tải trang ${page}, ${data.items.length} mặt hàng.` : ''}
      </p>
      {isPaused && <p className="text-warn" role="alert">{data
        ? 'Mất kết nối. Đang hiển thị dữ liệu cũ và sẽ cập nhật khi có mạng.'
        : 'Mất kết nối. Gợi ý sẽ tự tải khi có mạng.'}</p>}
      {isError && !isPaused && <p className="text-bad" role="alert">{data
        ? 'Không thể cập nhật. Đang hiển thị dữ liệu cũ từ lần tải thành công gần nhất.'
        : 'Không tải được gợi ý. Kiểm tra kết nối và thử lại.'}</p>}
      {data && <>
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-ink-muted">
          <p>{formatDate(data.from)} – {formatDate(data.to)} · Dự trữ {data.coverDays} ngày</p>
          <p>Cập nhật {formatDateTime(data.updatedAt)}</p>
        </div>
        {data.totalCount === 0
          ? <p className="rounded-xl border border-line bg-surface p-5">Không có mặt hàng dưới mức tối thiểu đã đặt.</p>
          : <>
            <p className="text-lg font-semibold">{integer.format(data.totalCount)} mặt hàng dưới mức tối thiểu · <span className="text-brand-700">{integer.format(data.suggestedCount)} có gợi ý</span></p>
            <p className="flex items-start gap-2 text-sm">
              <WarningCircleIcon aria-hidden="true" className="shrink-0 text-warn" size={20} />
              Kiểm tra các phiếu chưa nhận trước khi đặt thêm. Gợi ý chưa trừ hàng đang đặt.
            </p>
            {page > pages ? <div className="space-y-3">
              <p>Trang này vượt quá {pages} trang hiện có.</p>
              <button className={button} onClick={() => go(1)}>Về trang 1</button>
            </div> : <SupplierGroups data={data} />}
            {pages > 1 && page <= pages && <nav aria-label="Phân trang gợi ý đặt hàng" className="flex flex-wrap items-center justify-center gap-3 lg:justify-end">
              <button className={button} disabled={page === 1} onClick={() => go(page - 1)}>Trước</button>
              <span>Trang {page}/{pages}</span>
              <button className={button} disabled={page === pages} onClick={() => go(page + 1)}>Sau</button>
            </nav>}
          </>}
      </>}
      {count > 0 && <div className="sticky bottom-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 shadow-sm lg:bottom-3">
        <details className="min-w-0 [overflow-wrap:anywhere]">
          <summary className="min-h-12 cursor-pointer py-3 font-semibold" aria-live="polite">Đã chọn {count}/100</summary>
          <div className="max-h-[30dvh] overflow-auto">
            <p>Giữ lượng tại lúc chọn, kể cả khi gợi ý thay đổi.</p>
            {selection.map(i => <button key={i.productId} className="block min-h-12 text-left text-bad" onClick={() => toggle(i)}>
              Bỏ {i.productName} · {i.suggestedQty} {i.unitName}
            </button>)}
          </div>
        </details>
        <button className={primary} onClick={() => navigate('/dat-hang/tao', { state: { selected: true } })}>Lập phiếu</button>
      </div>}
    </div>
  )
}

function SupplierGroups({ data }: { data: OrderSuggestions }) {
  const groups = new Map<number | null, OrderSuggestion[]>()
  for (const item of data.items) {
    const list = groups.get(item.supplierId) ?? []
    list.push(item)
    groups.set(item.supplierId, list)
  }
  return Array.from(groups, ([id, items]) => (
    <section key={id ?? 'missing'} aria-labelledby={`supplier-${id}`} className="overflow-hidden rounded-xl border border-line bg-surface [overflow-wrap:anywhere]">
      <h2 id={`supplier-${id}`} className="bg-brand-50 px-4 py-3 text-lg font-bold text-brand-700">
        {items[0]?.supplierName ?? 'Cần chọn nhà cung cấp'}
      </h2>
      <div aria-hidden="true" className="hidden grid-cols-5 gap-4 border-t border-line px-4 py-3 text-right text-sm font-semibold text-ink-muted lg:grid">
        <span className="text-left">Mặt hàng</span><span>Tồn / Tối thiểu</span><span>Bán/ngày</span><span>Còn đủ bán</span><span>Gợi ý đặt</span>
      </div>
      <ul>{items.map(item => <ProductRow key={item.productId} item={item} coverDays={data.coverDays} />)}</ul>
    </section>
  ))
}

function ProductRow({ item, coverDays }: { item: OrderSuggestion; coverDays: number }) {
  const base = item.baseUnitName ?? 'đơn vị cơ sở'
  const pack = item.factor && item.factor > 1 ? `1 ${item.unitName} = ${integer.format(item.factor)} ${base}` : null
  const negative = BigInt(item.stock) < 0n
  const selected = useSelection(s => s.items.some(i => i.productId === item.productId))
  const full = useSelection(s => s.items.length >= 100)
  return (
    <li className="grid grid-cols-2 items-baseline gap-x-4 gap-y-2 border-t border-line px-4 pt-4 text-sm lg:grid-cols-5 lg:text-right">
      <div className="text-left">
        <h3 className="text-base font-semibold">{item.productName}</h3>
        {(selected || item.status === 'suggested') && <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-brand-700">
          <input type="checkbox" className="size-5 accent-brand-600" aria-label={'Chọn ' + item.productName}
            checked={selected} disabled={full && !selected} onChange={() => toggle(item)} />Chọn
        </label>}
        {(negative || item.needsCount) && <p className="text-warn">{negative ? 'Tồn âm · ' : ''}Cần kiểm kê</p>}
        {item.supplierStatus === 'inactive' && <p className="text-warn">Nhà cung cấp đã ngừng hoạt động</p>}
        {item.supplierStatus === 'missing' && <p className="text-warn">Chưa chọn nhà cung cấp</p>}
      </div>
      <div className="col-start-2 row-start-1 text-right lg:col-start-5">
        <span className="sr-only">Gợi ý đặt </span>
        {item.status === 'missing_unit' ? <span className="font-semibold text-warn">Kiểm tra đơn vị cơ sở</span>
          : item.suggestedQty === null ? <span className="text-ink-muted">Chưa cần đặt</span>
          : <strong className="text-lg text-brand-700">{quantity(item.suggestedQty)} {item.unitName}</strong>}
        {pack && <p className="text-ink-muted">{pack}</p>}
        {item.unitSource === 'base' && <p className="text-ink-muted">Dùng đơn vị cơ sở vì thiếu quy cách nhập đang hoạt động</p>}
      </div>
      <p className="col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1">
        <span className="lg:sr-only">Tồn </span><span className={negative ? 'font-semibold text-bad' : ''}>{quantity(item.stock)}</span>
        {' / '}<span className="lg:sr-only">Tối thiểu </span>{integer.format(item.minStock)} {base}
      </p>
      <p className="lg:col-start-3 lg:row-start-1"><span className="lg:sr-only">Bán </span>{quantity(item.dailyAverage)} {base}<span className="lg:sr-only">/ngày</span></p>
      <p className="text-right lg:col-start-4 lg:row-start-1">{item.daysLeft === null ? 'Chưa có lượt bán'
        : <><span className="lg:sr-only">Còn </span>{quantity(item.daysLeft)} ngày</>}</p>
      <details className="col-span-full text-left">
        <summary className="min-h-12 w-fit cursor-pointer py-3 font-semibold text-brand-700 focus-visible:outline-2">
          Cách tính<span className="sr-only"> cho {item.productName}</span>
        </summary>
        <div className="space-y-1 pb-4 text-ink-muted">
          <p>Đã bán {quantity(item.soldBaseQty)} {base} trong 14 ngày, tính cả hôm nay.</p>
          <p>Lấy lượng bán chia 14, nhân {coverDays} ngày dự trữ rồi trừ tồn hiện tại ({quantity(item.stock)} {base}).</p>
          {item.status === 'suggested' && <p>Làm tròn phần thiếu lên theo {item.unitName}{pack ? ` (${pack})` : ''}.</p>}
          {item.status === 'not_needed' && <p>Tồn hiện tại đã đủ cho kỳ dự trữ.</p>}
          {item.status === 'missing_unit' && <p>Cần đơn vị cơ sở đang hoạt động để tính lượng đặt.</p>}
        </div>
      </details>
    </li>
  )
}

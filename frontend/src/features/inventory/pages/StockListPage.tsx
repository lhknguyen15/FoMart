import { ExportExcel } from '../../report/ExportExcel'
import { CalendarXIcon, CaretRightIcon, MagnifyingGlassIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuthStore } from '../../../stores/useAuthStore'
import type { ProductListItemResponse, ProductStockFilter } from '../../../api/catalog'
import { ChoiceChips, type Choice } from '../../../components/ui/ChoiceChips'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { useLocations } from '../../catalog/hooks/useLocations'
import { useProductBrowse } from '../../catalog/hooks/useProducts'
import { StockBadges } from '../components/StockBadges'
import { usePendingDisposalCount } from '../hooks/useDisposals'
import { useExpirySummary } from '../hooks/useStock'

const filterChoices: Choice<ProductStockFilter>[] = [
  { value: '', label: 'Tất cả' },
  { value: 'low', label: 'Sắp hết' },
  { value: 'negative', label: 'Tồn âm' },
  { value: 'needs_count', label: 'Cần kiểm kê' },
]

// Tồn tính theo đơn vị cơ sở (quyết định số 2); số âm in màu lỗi kèm nhãn "Tồn âm".
const stockText = (item: ProductListItemResponse) => (
  <span className={`font-semibold ${item.totalStock < 0 ? 'text-bad' : ''}`}>
    {item.totalStock} {item.baseUnitName}
  </span>
)

// Cột của bảng tồn kho trên máy tính (DESIGN.md > Tables).
const columns: DataColumn<ProductListItemResponse>[] = [
  { header: 'Sản phẩm', cell: (item) => item.name },
  { header: 'Nhóm hàng', cell: (item) => item.categoryName ?? <span className="text-ink-muted">—</span>, className: 'hidden xl:table-cell' },
  { header: 'Tồn', cell: stockText, align: 'right' },
  { header: 'Tối thiểu', cell: (item) => (item.minStock > 0 ? item.minStock : '—'), align: 'right' },
  { header: 'Tình trạng', cell: (item) => <StockBadges item={item} /> },
]

// Tồn kho (UC-10, SC-06/07): danh sách sản phẩm và tổng tồn, lọc sắp hết / tồn âm / cần kiểm kê; chạm để xem lô và thẻ kho.
export function StockListPage() {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  const [keyword, setKeyword] = useState('')
  const [params, setParams] = useSearchParams()
  const filter = filterChoices.find(choice => choice.value === params.get('stockFilter'))?.value ?? ''
  const setFilter = (value: ProductStockFilter | '') => setParams(previous => {
    const next = new URLSearchParams(previous)
    if (value) next.set('stockFilter', value)
    else next.delete('stockFilter')
    return next
  })
  const locations = useLocations()
  const summary = useExpirySummary()
  const pendingDisposals = usePendingDisposalCount().data
  const pendingPrices = owner && params.get('status') === 'incomplete'
  const products = useProductBrowse({ keyword: keyword.trim() || undefined, stockFilter: filter || undefined,
    status: pendingPrices ? 'incomplete' : undefined, pageSize: 30 })
  const items = products.data?.pages.flatMap((page) => page.items) ?? []
  const totalCount = products.data?.pages[0]?.totalCount ?? 0

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:max-w-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-2xl font-bold">Tồn kho</h1><ExportExcel data="catalog" />
        {owner && <Link className="min-h-12 py-3 font-semibold text-brand-700" to="/danh-muc">Quản lý danh mục</Link>}
        {/* Trên điện thoại các màn hình phụ (Hạn dùng, Xuất hủy) vào từ đây; trên máy tính có thêm ở menu bên. */}
        <span className="flex flex-wrap gap-x-4 text-sm font-semibold">
          {owner && <Link to="/dat-hang/goi-y" className="flex min-h-12 items-center text-brand-700 underline-offset-4 hover:underline">Gợi ý đặt hàng</Link>}
          {(locations.data?.length ?? 0) >= 2 && <Link to="/chuyen-kho" className="flex min-h-12 items-center text-brand-700 underline-offset-4 hover:underline">Chuyển kho</Link>}
          <Link to="/kiem-ke" className="flex min-h-11 items-center text-brand-700 underline-offset-4 hover:underline">Kiểm kê</Link>
          <Link to="/han-dung" className="flex min-h-11 items-center text-brand-700 underline-offset-4 hover:underline">
            Hạn dùng
          </Link>
          <Link to="/xuat-huy" className="flex min-h-11 items-center text-brand-700 underline-offset-4 hover:underline">
            Xuất hủy{pendingDisposals ? ` · ${pendingDisposals} chờ duyệt` : ''}
          </Link>
        </span>
      </div>

      {owner && <label className="flex min-h-12 items-center gap-2 self-start font-semibold">
        <input className="size-5" type="checkbox" checked={pendingPrices} onChange={event => {
          const next = new URLSearchParams(params)
          if (event.target.checked) next.set('status', 'incomplete')
          else next.delete('status')
          setParams(next)
        }} />
        Chỉ hiện sản phẩm chờ duyệt giá
      </label>}
      {summary.data && summary.data.expiredLots + summary.data.nearLots > 0 && (
        <Link
          to="/han-dung"
          className="flex items-center gap-3 rounded-xl border-2 border-warn/50 bg-warn/10 px-4 py-3 font-semibold active:bg-warn/20 lg:max-w-3xl"
        >
          <CalendarXIcon size="1.5rem" weight="bold" className="shrink-0 text-warn" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {summary.data.expiredLots > 0 && <span className="text-bad">{summary.data.expiredLots} lô đã hết hạn</span>}
            {summary.data.expiredLots > 0 && summary.data.nearLots > 0 && ', '}
            {summary.data.nearLots > 0 && <span className="text-warn">{summary.data.nearLots} lô sắp hết hạn</span>}
            <span className="block text-sm font-normal text-ink-muted">Xem danh sách hạn dùng</span>
          </span>
          <CaretRightIcon size="1.25rem" className="shrink-0 text-ink-muted" aria-hidden="true" />
        </Link>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 lg:flex-row lg:items-end lg:gap-6 lg:p-4">
        <div className="flex flex-col gap-1 lg:w-96">
          <label htmlFor="stock-search" className="text-sm font-semibold">
            Tìm sản phẩm
          </label>
          <div className="relative">
            <MagnifyingGlassIcon size="1.125rem" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
            <input
              id="stock-search"
              type="search"
              autoComplete="off"
              placeholder="Tên không dấu hoặc mã vạch"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              className="h-12 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-base focus:border-brand-600 focus:outline-2 focus:outline-brand-500/40"
            />
          </div>
        </div>
        <ChoiceChips label="Lọc theo tồn" choices={filterChoices} value={filter} onChange={setFilter} />
      </div>

      <p className="text-sm text-ink-muted" aria-live="polite">
        {products.isPending ? 'Đang tải…' : `${totalCount} sản phẩm`}
      </p>
      {products.isError && <p className="font-semibold text-bad">{products.error.message}</p>}

      {items.length > 0 && (
        <DataTable
          caption="Tồn kho theo sản phẩm"
          rows={items}
          columns={columns}
          rowKey={(item) => item.id}
          rowHref={(item) => `/ton-kho/${item.id}`}
          dimmed={products.isPlaceholderData}
          renderCard={(item) => (
            <>
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 font-semibold">{item.name}</span>
                <span className="shrink-0 tabular-nums">{stockText(item)}</span>
              </span>
              <StockBadges item={item} />
            </>
          )}
        />
      )}
      {!products.isPending && !products.isError && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-line bg-surface px-4 py-6 text-center text-ink-muted">Không có sản phẩm nào khớp.</p>
      )}

      {products.hasNextPage && (
        <button
          type="button"
          onClick={() => void products.fetchNextPage()}
          disabled={products.isFetchingNextPage}
          className="min-h-11 rounded-lg border border-line bg-surface px-4 font-semibold active:bg-brand-50 disabled:opacity-60 lg:self-start"
        >
          {products.isFetchingNextPage ? 'Đang tải…' : `Xem thêm (còn ${totalCount - items.length})`}
        </button>
      )}
    </div>
  )
}

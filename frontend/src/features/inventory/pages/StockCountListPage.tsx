import { Link, useSearchParams } from 'react-router'
import type { StockCountListItemResponse, StockCountStatus } from '../../../api/inventory'
import { ChoiceChips } from '../../../components/ui/ChoiceChips'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { formatDateTime } from '../../../lib/format'
import { StockCountStatusBadge } from '../components/StockCountStatusBadge'
import { useStockCountList } from '../hooks/useStockCounts'

const columns: DataColumn<StockCountListItemResponse>[] = [
  { header: 'Mã', cell: c => c.code }, { header: 'Trạng thái', cell: c => <StockCountStatusBadge status={c.status} /> },
  { header: 'Phạm vi', cell: c => c.locationName ?? c.categoryName ?? (c.scopeType === 'suggested' ? 'Theo gợi ý' : 'Toàn bộ') },
  { header: 'Đã đếm', cell: c => `${c.countedLines}/${c.lineCount}`, align: 'right' },
  { header: 'Người lập', cell: c => c.createdByName }, { header: 'Lập lúc', cell: c => formatDateTime(c.createdAt) },
]

// SC-13: danh sách phiếu, đếm mù và duyệt chênh lệch.
export function StockCountListPage() {
  const [params, setParams] = useSearchParams()
  const rawStatus = params.get('status')
  const status = rawStatus === 'counting' || rawStatus === 'submitted' || rawStatus === 'approved' || rawStatus === 'cancelled' ? rawStatus : ''
  const setStatus = (value: StockCountStatus | '') => setParams(previous => {
    const next = new URLSearchParams(previous)
    if (value) next.set('status', value)
    else next.delete('status')
    return next
  })
  const list = useStockCountList(status || undefined)
  const items = list.data?.pages.flatMap(p => p.items) ?? []
  return <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:max-w-none">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Kiểm kê</h1>
      <Link to="/kiem-ke/moi" className="flex min-h-12 items-center rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700">Tạo phiếu kiểm kê</Link></div>
    <p className="max-w-prose text-ink-muted">Đếm hàng thực tế, gửi phiếu rồi xử lý chênh lệch. Bạn vẫn có thể bán hàng trong lúc kiểm kê.</p>
    <ChoiceChips label="Trạng thái" value={status} onChange={setStatus} choices={[
      { value: '', label: 'Tất cả' }, { value: 'counting', label: 'Đang đếm' }, { value: 'submitted', label: 'Chờ duyệt' },
      { value: 'approved', label: 'Đã duyệt' }, { value: 'cancelled', label: 'Đã hủy' },
    ]} />
    {list.isPending && <p role="status">Đang tải phiếu kiểm kê…</p>}
    {list.isError && <p role="alert" className="text-bad">{list.error.message}</p>}
    {items.length > 0 && <DataTable caption="Phiếu kiểm kê, mới nhất trước" rows={items} columns={columns} rowKey={c => c.id} rowHref={c => `/kiem-ke/${c.id}`}
      renderCard={c => <><span className="flex flex-wrap items-center justify-between gap-2"><strong className="tabular-nums">{c.code}</strong><StockCountStatusBadge status={c.status} /></span>
        <span>{c.locationName ?? c.categoryName ?? (c.scopeType === 'suggested' ? 'Theo gợi ý' : 'Toàn tiệm')} · Đã đếm {c.countedLines}/{c.lineCount} dòng</span><span className="text-sm text-ink-muted">{c.createdByName} · {formatDateTime(c.createdAt)}</span></>} />}
    {list.isSuccess && !items.length && <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-muted">Chưa có phiếu phù hợp. Tạo phiếu để bắt đầu đếm hàng.</p>}
    {list.hasNextPage && <button type="button" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} className="min-h-11 rounded-lg border border-line px-4 font-semibold disabled:opacity-60">{list.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm'}</button>}
  </div>
}

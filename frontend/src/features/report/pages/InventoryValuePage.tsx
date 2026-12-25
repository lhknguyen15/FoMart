import { ExportExcel } from '../ExportExcel'
import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { InventoryValueGroup, InventoryValueItemResponse } from '../../../api/report'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { formatDateTime } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useInventoryValue } from '../hooks/useReport'

const button = 'min-h-12 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'
const integer = new Intl.NumberFormat('vi-VN')
const money = (value: string | null) => value === null ? 'Chưa xác định đầy đủ' : `${integer.format(BigInt(value))}đ`
const quantity = (item: InventoryValueItemResponse) => item.baseQty === null ? `Số sản phẩm: ${integer.format(item.totals.productCount)}` : `${integer.format(BigInt(item.baseQty))} ${item.baseUnitName}`
const notes = (item: InventoryValueItemResponse) => [item.totals.unknownStockRowCount > 0 ? `${item.totals.unknownStockRowCount} dòng chưa biết vốn` : '', item.totals.negativeStockRowCount > 0 ? 'Có dòng tồn âm' : ''].filter(Boolean).join(' · ') || '—'
const views: { value: InventoryValueGroup; label: string }[] = [{ value: 'product', label: 'Sản phẩm' }, { value: 'location', label: 'Vị trí' }, { value: 'category', label: 'Nhóm hàng' }]
const positive = (s: string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s) >= 1 && Number(s) <= 2147483647

export function InventoryValuePage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const groupText = search.get('groupBy') ?? 'product', pageText = search.get('page') ?? '1', sizeText = search.get('pageSize') ?? '25'
  const valid = views.some(v => v.value === groupText) && positive(pageText) && ['25', '50'].includes(sizeText)
  const groupBy = groupText as InventoryValueGroup, page = Number(pageText), pageSize = Number(sizeText)
  const report = useInventoryValue(valid ? { groupBy, page, pageSize } : undefined)
  const data = report.data
  const key = `${groupText}/${pageText}/${sizeText}`
  const refreshing = useRef<string | null>(null)
  useEffect(() => {
    if (refreshing.current !== key || report.isFetching) return
    refreshing.current = null
    if (!report.isError && data && page > 1 && page > data.totalPages)
      setSearch({ groupBy, page: '1', pageSize: sizeText }, { replace: true })
  }, [key, report.isFetching, report.isError, data, page, groupBy, sizeText, setSearch])
  if (!owner) return <p role="alert">Báo cáo giá trị tồn kho chỉ dành cho chủ tiệm.</p>
  const selectView = (view: InventoryValueGroup) => setSearch({ groupBy: view, page: '1', pageSize: ['25', '50'].includes(sizeText) ? sizeText : '25' })
  const movePage = (next: number) => setSearch({ groupBy, page: String(next), pageSize: sizeText })
  const refresh = () => { refreshing.current = key; void report.refetch() }
  const columns: DataColumn<InventoryValueItemResponse>[] = [
    { header: views.find(v => v.value === groupBy)?.label ?? 'Nhóm', cell: item => <><span className="block max-w-64 whitespace-normal wrap-anywhere font-semibold">{item.name}</span><span className="block text-sm text-ink-muted">{item.id === null ? 'Chưa phân nhóm' : `#${item.id}`}</span></> },
    { header: groupBy === 'product' ? 'Tồn cơ sở' : 'Số sản phẩm', cell: quantity, className: 'tabular-nums whitespace-normal! wrap-anywhere', align: 'right' },
    { header: 'Phần đã biết vốn', cell: item => money(item.totals.knownValue), className: 'tabular-nums whitespace-normal! wrap-anywhere', align: 'right' },
    { header: 'Giá trị đầy đủ', cell: item => money(item.totals.value), className: 'tabular-nums whitespace-normal! wrap-anywhere', align: 'right' },
    { header: 'Lưu ý', cell: notes, className: 'max-w-56 whitespace-normal! wrap-anywhere' },
  ]
  return <div className="min-w-0 space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">Giá trị tồn kho</h1>{data && <ExportExcel data={data} />}<p className="mt-2 max-w-prose text-ink-muted">Giá vốn các lô hiện còn số dư, kể cả tồn âm. Đây là tồn hiện tại, không phải giá bán dự kiến.</p></div><Link to="/bao-cao/ton-that" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổn thất</Link><Link className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline" to="/bao-cao/ton-lau">Xem tồn lâu</Link></header>
    <div role="group" aria-label="Xem theo" className="flex flex-wrap gap-2">{views.map(v => <button key={v.value} className={`${button} aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-700`} aria-pressed={valid && groupBy === v.value} onClick={() => selectView(v.value)}>{v.label}</button>)}</div>
    {!valid && <p role="alert" className="text-bad">Bộ lọc trong địa chỉ chưa hợp lệ. Chọn cách xem để về trang 1.</p>}
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải giá trị tồn kho…' : report.isError ? 'Không tải được báo cáo.' : data ? `Có ${data.totalCount} nhóm. Đang hiển thị ${data.items.length} nhóm, trang ${page}/${Math.max(1, data.totalPages)}.` : ''}</p>
    {valid && report.isPending && <p className="text-ink-muted">Đang tải giá trị tồn kho…</p>}
    {valid && data && report.isFetching && <p className="text-sm text-ink-muted">Đang cập nhật… Số liệu bên dưới là lần tải thành công gần nhất.</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4"><p className="min-w-0 flex-1">Không tải được báo cáo. {report.error.message}{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p><button className={button} disabled={report.isFetching} onClick={refresh}>Thử lại</button></div>}
    {valid && data && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-ink-muted">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p><button className={button} disabled={report.isFetching} onClick={refresh}>Làm mới</button></div>
      <section aria-label="Giá trị tồn toàn tiệm" className="space-y-4 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-semibold">Toàn tiệm</h2>
        <dl className="space-y-3"><div><dt className="text-sm text-ink-muted">Giá trị đầy đủ</dt><dd data-testid="iv-full-value" className="mt-1 text-xl font-bold tabular-nums wrap-anywhere">{data.summary.value === null ? 'Chưa xác định đầy đủ' : money(data.summary.value)}</dd></div>
          <div><dt className="text-sm text-ink-muted">Phần đã biết vốn</dt><dd data-testid="iv-known-value" className="font-semibold tabular-nums wrap-anywhere">{money(data.summary.knownValue)}</dd></div></dl>
        {!data.summary.isComplete && <p className="max-w-prose text-sm text-warn">{data.summary.unknownProductCount} sản phẩm / {data.summary.unknownStockRowCount} dòng chưa biết vốn. Phần đã biết vốn chưa phải giá trị đầy đủ của tồn kho.</p>}
        <p className="text-sm text-ink-muted">{data.summary.productCount} sản phẩm · {data.summary.stockRowCount} dòng tồn khác 0 toàn tiệm</p>
        {data.summary.negativeStockRowCount > 0 && <p className="text-sm text-warn">Cảnh báo: {data.summary.negativeStockRowCount} dòng tồn âm; giá trị có thể âm.</p>}
      </section>
      {groupBy === 'location' && <p className="max-w-prose text-sm text-ink-muted">Một sản phẩm có thể ở nhiều vị trí; không cộng số sản phẩm các vị trí để ra toàn tiệm.</p>}
      <details className="max-w-prose text-sm text-ink-muted"><summary className="min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-2 focus-visible:outline-brand-500">Cách tính giá trị tồn</summary><p className="mt-2">Tên, nhóm và đơn vị theo danh mục hiện tại, kể cả sản phẩm ngừng bán và lô hết hạn. Tồn cơ sở cộng cả số âm; không cộng số lượng khác đơn vị giữa các sản phẩm.</p></details>
      {data.totalCount === 0 ? <p className="py-6 text-center text-ink-muted">Không có dòng tồn khác 0 trong báo cáo này.</p> : data.items.length === 0 ? <div className="flex flex-col items-center gap-3 py-6"><p>Trang này vượt quá danh sách hiện tại.</p><button className={button} onClick={() => movePage(1)}>Về trang 1</button></div> :
        <DataTable caption={`Giá trị tồn theo ${views.find(v => v.value === groupBy)?.label.toLowerCase()}, trang ${page}`} rows={data.items} columns={columns} rowKey={item => `${item.kind}/${item.id ?? 'null'}`} renderCard={item => <>
          <span className="font-semibold wrap-anywhere">{item.name}</span><span className="text-sm text-ink-muted">{item.id === null ? 'Chưa phân nhóm' : `#${item.id}`}</span><span className="tabular-nums wrap-anywhere">{item.baseQty === null ? quantity(item) : `Tồn cơ sở: ${quantity(item)}`}</span>
          <span className="text-sm tabular-nums wrap-anywhere">Phần đã biết vốn: {money(item.totals.knownValue)}</span><span className="text-sm tabular-nums wrap-anywhere">Giá trị đầy đủ: {money(item.totals.value)}</span>{notes(item) !== '—' && <span className="text-sm text-warn wrap-anywhere">{notes(item)}</span>}
        </>} />}
      <p className="max-w-prose text-sm text-ink-muted wrap-anywhere">Bù làm tròn toàn bộ nhóm: {money(data.knownValueAdjustment)} (không phải riêng trang này). Cộng các nhóm đã làm tròn và khoản bù bằng phần đã biết vốn toàn tiệm.</p>
    </>}
    {valid && <div className="flex flex-wrap items-center justify-between gap-4"><label className="flex flex-col gap-1 text-sm font-semibold">Nhóm mỗi trang<select className="h-12 rounded-lg border border-line bg-surface px-3 text-base focus:outline-2 focus:outline-brand-500" value={pageSize} onChange={e => setSearch({ groupBy, page: '1', pageSize: e.target.value })}><option value="25">25</option><option value="50">50</option></select></label>
      {data && <nav aria-label="Phân trang giá trị tồn" className="flex flex-wrap items-center gap-2"><button className={button} disabled={page <= 1 || report.isFetching} onClick={() => movePage(page - 1)}>Trước</button><span className="text-sm tabular-nums">Trang {page}/{Math.max(1, data.totalPages)}</span><button className={button} disabled={page >= data.totalPages || report.isFetching} onClick={() => movePage(page + 1)}>Sau</button></nav>}
    </div>}
  </div>
}

import { ExportExcel } from '../ExportExcel'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigationType, useSearchParams } from 'react-router'
import { z } from 'zod'
import type { SlowMovingItemResponse } from '../../../api/report'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { formatDate, formatDateTime } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useSlowMoving } from '../hooks/useReport'

const positive = (text: string) => /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) >= 1 && Number(text) <= 2147483647
const schema = z.object({ days: z.string().refine(value => positive(value) && Number(value) <= 365, 'Nhập số ngày nguyên từ 1 đến 365.') })
const button = 'min-h-12 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'
const field = 'h-12 min-w-0 rounded-lg border border-line bg-surface px-3 text-base focus:outline-2 focus:outline-brand-500'
const integer = new Intl.NumberFormat('vi-VN')
const quantity = (item: SlowMovingItemResponse) => `${integer.format(BigInt(item.baseQty))} ${item.baseUnitName}`
const lastSale = (item: SlowMovingItemResponse) => item.lastPaidAt === null ? 'Chưa từng bán' : formatDateTime(item.lastPaidAt)
const columns: DataColumn<SlowMovingItemResponse>[] = [
  { header: 'Sản phẩm / Nhóm', cell: item => <><span className="block max-w-64 wrap-anywhere whitespace-normal font-semibold">{item.name}</span><span className="block max-w-64 wrap-anywhere whitespace-normal text-sm text-ink-muted">#{item.productId} · {item.categoryName ?? 'Chưa phân nhóm'}</span></> },
  { header: 'Tồn cơ sở', cell: quantity, align: 'right' },
  { header: 'Lần bán cuối', cell: lastSale, className: 'tabular-nums' },
  { header: 'Số ngày không bán', cell: item => item.idleDays === null ? '—' : integer.format(item.idleDays), align: 'right' },
  { header: 'Lưu ý', cell: item => item.hasNegativeStock ? <span className="whitespace-normal text-warn">Có dòng tồn âm</span> : '—' },
]

export function SlowMovingPage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const navigation = useNavigationType()
  const daysText = search.get('days') ?? '30'
  const pageText = search.get('page') ?? '1'
  const sizeText = search.get('pageSize') ?? '25'
  const valid = positive(daysText) && Number(daysText) <= 365 && positive(pageText) && ['25', '50'].includes(sizeText)
  const days = Number(daysText), page = Number(pageText), pageSize = Number(sizeText)
  const form = useForm<{ days: string }>({ resolver: zodResolver(schema), values: { days: daysText } })
  const draftDays = useWatch({ control: form.control, name: 'days' })
  const { reset } = form
  useEffect(() => { if (navigation === 'POP') reset({ days: daysText }) }, [daysText, pageText, sizeText, navigation, reset])
  const report = useSlowMoving(valid ? { days, page, pageSize } : undefined)
  const refreshKey = useRef<string | null>(null)
  const filterKey = `${daysText}/${pageText}/${sizeText}`
  const data = report.data
  useEffect(() => {
    if (refreshKey.current !== filterKey || report.isFetching) return
    refreshKey.current = null
    if (!report.isError && data && page > 1 && page > data.totalPages)
      setSearch({ days: daysText, page: '1', pageSize: sizeText }, { replace: true })
  }, [data, report.isFetching, report.isError, filterKey, page, daysText, sizeText, setSearch])
  if (!owner) return <p role="alert">Báo cáo hàng tồn lâu chỉ dành cho chủ tiệm.</p>
  const apply = (value: string) => {
    reset({ days: value })
    setSearch({ days: value, page: '1', pageSize: ['25', '50'].includes(sizeText) ? sizeText : '25' })
  }
  const refresh = () => { refreshKey.current = filterKey; void report.refetch() }
  const movePage = (next: number) => setSearch({ days: daysText, page: String(next), pageSize: sizeText })
  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Hàng tồn lâu</h1>{data && <ExportExcel data={data} />}<p className="mt-2 max-w-prose text-ink-muted">Sản phẩm còn tồn, không có lần bán đã thanh toán trong N ngày.</p></div>
      <Link to="/bao-cao/ton-that" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổn thất</Link><Link to="/bao-cao/gia-tri-ton" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Giá trị tồn</Link><Link className="flex min-h-12 items-center font-semibold text-brand-700" to="/bao-cao/ban-chay">Xem bán chạy</Link>
    </header>
    <form noValidate onSubmit={form.handleSubmit(value => apply(value.days))} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-col gap-1"><label htmlFor="sm-days" className="text-sm font-semibold">Số ngày không bán</label>
          <input id="sm-days" type="number" min="1" max="365" step="1" inputMode="numeric" className={field} {...form.register('days')} aria-invalid={!!form.formState.errors.days} aria-describedby={form.formState.errors.days ? 'sm-days-error sm-days-help' : 'sm-days-help'} />
        </div>
        <button className="min-h-12 rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500">Xem báo cáo</button>
      </div>
      {form.formState.errors.days && <p role="alert" id="sm-days-error" className="text-sm text-bad">{form.formState.errors.days.message}</p>}
      {valid && draftDays !== daysText && <p className="text-sm text-ink-muted">Đang xem: {days} ngày. Nhấn Xem báo cáo để áp dụng thay đổi.</p>}
      <p id="sm-days-help" className="max-w-prose text-sm text-ink-muted">Từ 1 đến 365 ngày, tính cả hôm nay theo giờ Việt Nam đến thời điểm cập nhật. Đây là thời gian không bán, không phải tuổi từng lô hàng.</p>
      <div className="flex flex-wrap gap-2">{[7, 30, 60, 90].map(value => <button key={value} type="button" aria-pressed={valid && days === value} className={`${button} aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-700`} onClick={() => apply(String(value))}>{value} ngày</button>)}</div>
    </form>
    {!valid && <p role="alert" className="text-bad">Bộ lọc trong địa chỉ chưa hợp lệ. Chọn lại số ngày và xem báo cáo để về trang 1.</p>}
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải báo cáo hàng tồn lâu…' : report.isError ? 'Không tải được báo cáo.' : data ? `Tìm thấy ${data.totalCount} sản phẩm. Đang hiển thị ${data.items.length} sản phẩm, trang ${page}/${Math.max(1, data.totalPages)}, không bán trong ${data.days} ngày.` : ''}</p>
    {valid && report.isPending && <p className="text-ink-muted">Đang tải báo cáo hàng tồn lâu…</p>}
    {valid && data && report.isFetching && <p className="text-sm text-ink-muted">Đang cập nhật… Số liệu bên dưới là lần tải thành công gần nhất.</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4">
      <p className="min-w-0 flex-1">Không tải được báo cáo. {report.error.message}{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p><button type="button" className={button} disabled={report.isFetching} onClick={refresh}>Thử lại</button>
    </div>}
    {valid && data && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><div>
        <h2 className="text-lg font-semibold">Không bán trong {data.days} ngày · {formatDate(data.windowFrom)} đến {formatDate(data.date)}</h2>
        <p className="mt-1 text-sm text-ink-muted">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p>
      </div><button type="button" className={button} disabled={report.isFetching} onClick={refresh}>Làm mới</button></div>
      <section aria-label="Tổng sản phẩm đủ điều kiện" className="rounded-xl border border-line bg-surface p-4">
        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          <div><dt className="text-sm text-ink-muted">Sản phẩm đủ điều kiện</dt><dd data-testid="sm-product-count" className="text-xl font-bold tabular-nums">{data.summary.productCount}</dd></div>
          <div><dt className="text-sm text-ink-muted">Chưa từng bán</dt><dd data-testid="sm-never-count" className="font-semibold tabular-nums">{data.summary.neverSoldProductCount}</dd></div>
          <div><dt className="text-sm text-ink-muted">Có dòng tồn âm</dt><dd data-testid="sm-negative-count" className="font-semibold tabular-nums">{data.summary.negativeStockProductCount}</dd></div>
        </dl>
      </section>
      <div className="max-w-prose space-y-2 text-sm text-ink-muted">
        <p>Hàng chưa từng bán có thể là hàng mới; chưa xác định số ngày không bán.</p>
        <p>Tồn ròng toàn tiệm theo đơn vị cơ sở từng sản phẩm, đã cộng cả dòng tồn âm. Tên, nhóm và đơn vị theo danh mục hiện tại, kể cả sản phẩm ngừng bán. Chuyển kho, nhập hàng và kiểm kê không phải lần bán.</p>
      </div>
      {data.totalCount === 0 ? <p className="py-6 text-center text-ink-muted">Không có sản phẩm đủ điều kiện trong báo cáo này.</p> : data.items.length === 0 ?
        <div className="flex flex-col items-center gap-3 py-6"><p>Trang này vượt quá danh sách hiện tại.</p><button className={button} onClick={() => movePage(1)}>Về trang 1</button></div> :
        <DataTable caption={`Sản phẩm không bán trong ${data.days} ngày, trang ${page}`} rows={data.items} columns={columns} rowKey={item => item.productId} renderCard={item => <>
          <span className="font-semibold wrap-anywhere">{item.name}</span><span className="text-sm text-ink-muted wrap-anywhere">#{item.productId} · {item.categoryName ?? 'Chưa phân nhóm'}</span>
          <span className="tabular-nums wrap-anywhere">Tồn cơ sở: {quantity(item)}</span><span className="text-sm tabular-nums wrap-anywhere">Lần bán cuối: {lastSale(item)}</span>
          {item.idleDays !== null && <span className="text-sm tabular-nums">Số ngày không bán: {integer.format(item.idleDays)}</span>}
          {item.hasNegativeStock && <span className="text-sm text-warn">Có dòng tồn âm</span>}
        </>} />}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">Sản phẩm mỗi trang<select className={field} value={pageSize} onChange={event => setSearch({ days: daysText, page: '1', pageSize: event.target.value })}><option value="25">25</option><option value="50">50</option></select></label>
        <nav aria-label="Phân trang sản phẩm" className="flex flex-wrap items-center gap-2">
          <button className={button} disabled={page <= 1 || report.isFetching} onClick={() => movePage(page - 1)}>Trước</button>
          <span className="text-sm tabular-nums">Trang {page}/{Math.max(1, data.totalPages)}</span>
          <button className={button} disabled={page >= data.totalPages || report.isFetching} onClick={() => movePage(page + 1)}>Sau</button>
        </nav>
      </div>
    </>}
  </div>
}

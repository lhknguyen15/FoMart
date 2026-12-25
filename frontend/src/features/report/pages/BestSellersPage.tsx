import { ExportExcel } from '../ExportExcel'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigationType, useSearchParams } from 'react-router'
import type { BestSellerItemResponse } from '../../../api/report'
import { ChoiceChips } from '../../../components/ui/ChoiceChips'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { formatDate, formatDateTime, todayInVietnam } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useBestSellers } from '../hooks/useReport'
import { revenueSchema, type RevenueRange } from '../schemas/revenueSchema'

const integer = new Intl.NumberFormat('vi-VN')
const money = (value: string) => `${integer.format(BigInt(value))}đ`
const quantity = (item: BestSellerItemResponse) => item.baseQty === null ? 'Chưa xác định số lượng' : `${integer.format(BigInt(item.baseQty))} ${item.baseUnitName}`
const button = 'min-h-12 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'
const field = 'h-12 min-w-0 w-full rounded-lg border border-line bg-surface px-3 text-base focus:outline-2 focus:outline-brand-500'
const columns: DataColumn<BestSellerItemResponse>[] = [
  { header: 'Hạng', cell: i => i.rank },
  { header: 'Sản phẩm / Nhóm', cell: i => <><span className="block max-w-64 wrap-anywhere whitespace-normal font-semibold">{i.name}</span><span className="block max-w-64 wrap-anywhere whitespace-normal text-sm text-ink-muted">#{i.productId} · {i.categoryName ?? 'Chưa phân nhóm'}</span></> },
  { header: 'Số lượng', cell: quantity, align: 'right' },
  { header: 'Doanh thu', cell: i => money(i.revenue), align: 'right' },
  { header: 'Hóa đơn', cell: i => i.paidCount, align: 'right' },
]

export function BestSellersPage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const navigation = useNavigationType()
  const today = todayInVietnam()
  const from = search.get('from') ?? `${today.slice(0, 8)}01`
  const to = search.get('to') ?? today
  const metric = search.get('metric') ?? 'quantity'
  const limitText = search.get('limit') ?? '10'
  const validMetric = metric === 'quantity' || metric === 'revenue'
  const validLimit = ['10', '20', '50'].includes(limitText)
  const valid = validMetric && validLimit && revenueSchema.safeParse({ from, to }).success
  const limit = Number(limitText)
  const form = useForm<RevenueRange>({ resolver: zodResolver(revenueSchema), values: { from, to } })
  const draft = useWatch({ control: form.control })
  const { reset } = form
  useEffect(() => { if (navigation === 'POP') reset({ from, to }) }, [from, to, metric, limitText, navigation, reset])
  const report = useBestSellers(valid && validMetric ? { from, to, metric, limit } : undefined)
  if (!owner) return <p role="alert">Báo cáo bán chạy chỉ dành cho chủ tiệm.</p>
  const apply = (range: RevenueRange) => { reset(range); setSearch({ ...range, metric: validMetric ? metric : 'quantity', limit: validLimit ? limitText : '10' }) }
  const data = report.data
  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Hàng bán chạy</h1>{data && <ExportExcel data={data} />}<nav aria-label="Báo cáo" className="flex flex-wrap gap-4 font-semibold text-brand-700"><Link to="/bao-cao/ton-that" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổn thất</Link><Link to="/bao-cao/gia-tri-ton" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Giá trị tồn</Link><Link className="flex min-h-11 items-center" to="/bao-cao/doanh-thu">Xem doanh thu</Link><Link className="flex min-h-11 items-center" to="/bao-cao/lai-gop">Lãi gộp</Link><Link className="flex min-h-11 items-center" to="/bao-cao/ton-lau">Tồn lâu</Link></nav></header>
    <form noValidate onSubmit={form.handleSubmit(apply)} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">{(['from', 'to'] as const).map(name => <div key={name} className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-60">
        <label htmlFor={`bs-${name}`} className="text-sm font-semibold">{name === 'from' ? 'Từ ngày' : 'Đến ngày'}</label>
        <input id={`bs-${name}`} type="date" max={today} className={field} {...form.register(name)} aria-invalid={!!form.formState.errors[name]} aria-describedby={`bs-${name}-preview${form.formState.errors[name] ? ` bs-${name}-error` : ''}`} />
        <p id={`bs-${name}-preview`} className="text-sm text-ink-muted tabular-nums">{draft[name] && /^\d{4}-\d{2}-\d{2}$/.test(draft[name]) ? `Ngày đã chọn: ${formatDate(draft[name])}` : 'Chọn ngày/tháng/năm.'}</p>
        {form.formState.errors[name] && <p role="alert" id={`bs-${name}-error`} className="text-sm text-bad">{form.formState.errors[name]?.message}</p>}
      </div>)}<button className="min-h-12 rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500 sm:mt-6">Xem báo cáo</button></div>
      <p className="text-sm text-ink-muted">Ngày nhận tiền theo giờ Việt Nam, tính cả hai ngày, tối đa 366 ngày.</p>
      <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => apply({ from: today, to: today })}>Hôm nay</button><button type="button" className={button} onClick={() => apply({ from: new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10), to: today })}>7 ngày qua</button><button type="button" className={button} onClick={() => apply({ from: `${today.slice(0, 8)}01`, to: today })}>Tháng này</button></div>
    </form>
    <div className="flex flex-wrap items-end justify-between gap-4"><ChoiceChips label="Xếp theo" value={validMetric ? metric : ''} choices={[{ value: 'quantity', label: 'Số lượng' }, { value: 'revenue', label: 'Doanh thu' }]} onChange={value => setSearch({ from, to, metric: value || 'quantity', limit: limitText })} /><label className="flex flex-col gap-1 text-sm font-semibold">Số sản phẩm<select className={field} value={validLimit ? limitText : ''} onChange={event => setSearch({ from, to, metric, limit: event.target.value })}>{!validLimit && <option value="">Chọn top hợp lệ</option>}{[10, 20, 50].map(n => <option key={n} value={n}>Top {n}</option>)}</select></label></div>
    {!valid && <p role="alert" className="text-bad">Bộ lọc trong địa chỉ chưa hợp lệ. Chọn lại ngày, cách xếp và số sản phẩm rồi xem báo cáo.</p>}
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải báo cáo bán chạy…' : report.isError ? 'Không tải được báo cáo.' : data ? `Đã tải từ ${formatDate(from)} đến ${formatDate(to)}, ${data.items.length} sản phẩm, xếp theo ${metric === 'quantity' ? 'số lượng' : 'doanh thu'}.` : ''}</p>
    {valid && report.isPending && <p className="text-ink-muted">Đang tải báo cáo bán chạy…</p>}
    {valid && data && report.isFetching && <p className="text-sm text-ink-muted">Đang cập nhật… Số liệu bên dưới là lần tải thành công gần nhất.</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4"><p className="min-w-0 flex-1">Không tải được báo cáo. {report.error.message}{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p><button type="button" className={button} disabled={report.isFetching} onClick={() => void report.refetch()}>Thử lại</button></div>}
    {valid && data && <><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Từ {formatDate(data.from)} đến {formatDate(data.to)}</h2><p className="text-sm text-ink-muted">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p></div><button type="button" className={button} disabled={report.isFetching} onClick={() => void report.refetch()}>Làm mới</button></div>
      <section aria-labelledby="bs-summary" className="rounded-xl border border-line bg-surface p-4"><h2 id="bs-summary" className="mb-4 text-lg font-semibold">Doanh thu trong khoảng · {data.summary.paidCount} hóa đơn</h2>
        <dl className="mb-4 border-b border-line pb-4"><dt className="text-sm text-ink-muted">Toàn khoảng</dt><dd data-testid="bs-total-revenue" className="text-xl font-bold tabular-nums wrap-anywhere">{money(data.summary.revenue)}</dd></dl>
        <dl className="grid gap-4 sm:grid-cols-2">{([
        ['Sản phẩm đã khai báo', data.summary.declaredRevenue, 'bs-declared-revenue'], ['Hàng chưa khai báo', data.summary.undeclaredRevenue, 'bs-undeclared-revenue'], ['Doanh thu top', data.summary.topRevenue, 'bs-top-revenue'], ['Sản phẩm ngoài top', data.summary.otherRevenue, 'bs-other-revenue'],
      ] as const).map(([label, amount, id]) => <div key={id}><dt className="text-sm text-ink-muted">{label}</dt><dd data-testid={id} className="font-semibold tabular-nums wrap-anywhere">{money(amount)}</dd></div>)}</dl><p className="mt-4 text-sm text-ink-muted">Hàng chưa khai báo: {data.summary.undeclaredLineCount} dòng trong {data.summary.undeclaredPaidCount} hóa đơn, không xếp hạng sản phẩm.</p></section>
      <p className="max-w-prose text-sm text-ink-muted">Số lượng theo đơn vị cơ sở từng sản phẩm; chai, kg và hộp có quy cách khác nhau. Dùng số lượng và doanh thu lúc bán; tên, nhóm và đơn vị theo danh mục hiện tại, kể cả hàng ngừng bán. Hóa đơn chờ và đã hủy không tính.</p>
      {data.summary.unknownQuantityProductCount > 0 && <p role="note" className="rounded-lg border border-warn bg-surface p-3 text-sm text-warn">Chưa xác định số lượng của {data.summary.unknownQuantityProductCount} sản phẩm ({data.summary.unknownQuantityLineCount} dòng). Các sản phẩm này chỉ xếp theo doanh thu; khi xếp số lượng, doanh thu vẫn nằm trong sản phẩm ngoài top.</p>}
      <h2 className="text-lg font-semibold">Top {data.limit} theo {metric === 'quantity' ? 'số lượng' : 'doanh thu'}</h2>
      {data.summary.paidCount === 0 ? <p className="py-6 text-center text-ink-muted">Không có hóa đơn đã thanh toán còn hiệu lực trong khoảng này.</p> : data.items.length === 0 ? <p className="py-6 text-center text-ink-muted">Không có sản phẩm đủ điều kiện xếp hạng theo bộ lọc này; doanh thu vẫn có trong tổng báo cáo.</p> : <DataTable caption={`Top ${data.limit} theo ${metric === 'quantity' ? 'số lượng' : 'doanh thu'}`} rows={data.items} columns={columns} rowKey={i => i.productId} renderCard={i => <><span className="font-semibold wrap-anywhere">{i.rank}. {i.name}</span><span className="text-sm text-ink-muted wrap-anywhere">#{i.productId} · {i.categoryName ?? 'Chưa phân nhóm'}</span><span className="text-sm tabular-nums wrap-anywhere">Số lượng: {quantity(i)}</span><span className="text-sm tabular-nums wrap-anywhere">Doanh thu: {money(i.revenue)} · {i.paidCount} hóa đơn</span></>} />}
    </>}
  </div>
}

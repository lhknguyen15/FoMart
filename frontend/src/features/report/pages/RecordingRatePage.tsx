import { ExportExcel } from '../ExportExcel'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigationType, useSearchParams } from 'react-router'
import type { RecordingRateDay, RecordingRateTotals } from '../../../api/report'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { formatDate, formatDateTime, todayInVietnam } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useRecordingRate } from '../hooks/useReport'
import { revenueSchema, type RevenueRange } from '../schemas/revenueSchema'

const button = 'min-h-12 rounded-xl border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'
const input = 'h-12 min-w-0 w-full rounded-lg border border-line bg-surface px-3 text-base focus:outline-2 focus:outline-brand-500'
const integer = new Intl.NumberFormat('vi-VN')
const money = (value: string | null) => value === null ? 'Chưa xác định đầy đủ' : `${integer.format(BigInt(value))}đ`
const rate = (t: RecordingRateTotals) => t.rateStatus === 'missing_price' ? 'Chưa đủ giá bán' : t.recordingRateBasisPoints === null ? 'Chưa có doanh thu để tính' : `${Math.floor(t.recordingRateBasisPoints / 100)},${String(t.recordingRateBasisPoints % 100).padStart(2, '0')}%`
const notes = (t: RecordingRateTotals) => t.unpricedLineCount > 0 ? `${t.unpricedLineCount} dòng thiếu giá bán` : t.paidCount + t.unrecordedLineCount === 0 ? 'Không có chứng từ' : t.rateStatus === 'no_revenue' ? 'Có chứng từ, giá trị 0đ' : '—'
const positive = (s: string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s) >= 1 && Number(s) <= 2147483647

// UC-10/spec6.5: tỷ lệ toàn kỳ, giá hiện hành, ngày duyệt; không suy thành doanh thu thực thu.
export function RecordingRatePage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const navigation = useNavigationType()
  const today = todayInVietnam()
  const from = search.get('from') ?? `${today.slice(0, 8)}01`, to = search.get('to') ?? today
  const pageText = search.get('page') ?? '1', page = Number(pageText)
  const valid = revenueSchema.safeParse({ from, to }).success && positive(pageText)
  const form = useForm<RevenueRange>({ resolver: zodResolver(revenueSchema), values: { from, to } })
  const draft = useWatch({ control: form.control })
  const { reset } = form
  useEffect(() => { if (navigation === 'POP') reset({ from, to }) }, [from, to, pageText, navigation, reset])
  const report = useRecordingRate(valid ? { from, to } : undefined)
  const data = valid ? report.data : undefined
  const pages = data ? Math.ceil(data.days.length / 31) : 1
  const days = data?.days.slice((page - 1) * 31, page * 31) ?? []
  const apply = (range: RevenueRange) => { reset(range); setSearch({ ...range, page: '1' }) }
  const move = (next: number) => setSearch({ from, to, page: String(next) })
  const refresh = () => { void report.refetch() }
  if (!owner) return <p role="alert">Báo cáo tỷ lệ ghi nhận chỉ dành cho chủ tiệm.</p>
  const columns: DataColumn<RecordingRateDay>[] = [
    { header: 'Ngày', cell: d => formatDate(d.date) },
    { header: 'Đã ghi', cell: d => money(d.totals.recordedRevenue), align: 'right', className: 'max-w-56 whitespace-normal! wrap-anywhere' },
    { header: 'Chưa ghi (ước tính)', cell: d => money(d.totals.unrecordedRevenue), align: 'right', className: 'max-w-56 whitespace-normal! wrap-anywhere' },
    { header: 'Tỷ lệ', cell: d => rate(d.totals), align: 'right', className: 'max-w-48 whitespace-normal! wrap-anywhere' },
    { header: 'HĐ / Phiếu KK', cell: d => `${d.totals.paidCount} / ${d.totals.countDocumentCount}`, align: 'right' },
    { header: 'Lưu ý', cell: d => notes(d.totals), className: 'max-w-48 whitespace-normal! wrap-anywhere' },
  ]
  return <div className="min-w-0 space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">Tỷ lệ ghi nhận</h1>{data && <ExportExcel data={data} />}<p className="mt-2 max-w-prose text-ink-muted">Ước tính từ hóa đơn và kiểm kê duyệt trong kỳ.</p></div><nav aria-label="Báo cáo liên quan" className="flex flex-wrap gap-4"><Link className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline" to="/bao-cao/doanh-thu">Doanh thu</Link><Link className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline" to="/kiem-ke">Kiểm kê</Link></nav></header>
    <form noValidate onSubmit={form.handleSubmit(apply)} className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">{(['from', 'to'] as const).map(name => <div key={name} className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-60"><label className="text-sm font-semibold" htmlFor={`rr-${name}`}>{name === 'from' ? 'Từ ngày' : 'Đến ngày'}</label><input id={`rr-${name}`} type="date" max={today} {...form.register(name)} className={input} aria-invalid={!!form.formState.errors[name]} aria-describedby={`rr-hint rr-${name}-preview${form.formState.errors[name] ? ` rr-${name}-error` : ''}`} /><p id={`rr-${name}-preview`} className="text-sm text-ink-muted tabular-nums">{draft[name] && /^\d{4}-\d{2}-\d{2}$/.test(draft[name]) ? `Ngày đã chọn: ${formatDate(draft[name])}` : 'Chọn ngày hợp lệ.'}</p>{form.formState.errors[name] && <p role="alert" id={`rr-${name}-error`} className="text-sm text-bad">{form.formState.errors[name]?.message}</p>}</div>)}<button type="submit" className="min-h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:mt-6">Xem báo cáo</button></div>
      <p id="rr-hint" className="max-w-prose text-sm text-ink-muted">Ngày nhận tiền / ngày duyệt kiểm kê theo giờ Việt Nam, tính cả hai ngày, tối đa 366 ngày.</p>
      {(draft.from !== from || draft.to !== to) && <p className="text-sm text-ink-muted">Đang xem {formatDate(from)}–{formatDate(to)}. Nhấn Xem báo cáo để áp dụng ngày đã chọn.</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => apply({ from: today, to: today })}>Hôm nay</button><button type="button" className={button} onClick={() => apply({ from: new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10), to: today })}>7 ngày qua</button><button type="button" className={button} onClick={() => apply({ from: `${today.slice(0, 8)}01`, to: today })}>Tháng này</button></div>
    </form>
    {!valid && <p role="alert" className="text-bad">Bộ lọc trong địa chỉ chưa hợp lệ. Chọn lại ngày rồi bấm Xem báo cáo để về trang 1.</p>}
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải tỷ lệ ghi nhận…' : report.isError ? 'Không tải được báo cáo.' : data ? `Đã tải báo cáo. Hiển thị ${days.length} ngày, trang ${page}/${pages}.` : ''}</p>
    {valid && report.isPending && <p className="text-ink-muted">Đang tải tỷ lệ ghi nhận…</p>}
    {data && report.isFetching && <p className="text-sm text-ink-muted">Đang cập nhật… Số liệu bên dưới là lần tải thành công gần nhất.</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4"><p className="min-w-0 flex-1">Không tải được báo cáo. {report.error.message}{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p><button className={button} disabled={report.isFetching} onClick={refresh}>Thử lại</button></div>}
    {data && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Đang xem {formatDate(data.from)}–{formatDate(data.to)}</h2><p className="mt-1 text-sm text-ink-muted">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p></div><button className={button} disabled={report.isFetching} onClick={refresh}>Làm mới</button></div>
      <section aria-label="Tỷ lệ toàn kỳ" className="space-y-4 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-semibold">Tỷ lệ ghi nhận ước tính</h2><p data-testid="rr-rate" className="text-2xl font-bold tabular-nums wrap-anywhere">{rate(data.summary)}</p><p className="max-w-prose text-sm text-ink-muted">R / (R + U), tính từ toàn kỳ, không trung bình theo ngày.</p>
        <dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-ink-muted">Doanh thu đã ghi (R)</dt><dd data-testid="rr-recorded" className="mt-1 font-semibold tabular-nums wrap-anywhere">{money(data.summary.recordedRevenue)}</dd></div><div><dt className="text-sm text-ink-muted">Bán không ghi nhận ước tính (U)</dt><dd data-testid="rr-unrecorded" className="mt-1 font-semibold tabular-nums wrap-anywhere">{money(data.summary.unrecordedRevenue)}</dd></div><div><dt className="text-sm text-ink-muted">Tổng dùng để tính tỷ lệ (R + U)</dt><dd className="mt-1 tabular-nums wrap-anywhere">{money(data.summary.estimatedTotalRevenue)}</dd></div>{!data.summary.isComplete && <div><dt className="text-sm text-ink-muted">Phần ước tính đã định giá</dt><dd data-testid="rr-known" className="mt-1 tabular-nums wrap-anywhere">{money(data.summary.knownUnrecordedRevenue)}</dd></div>}</dl>
        {!data.summary.isComplete && <p className="max-w-prose text-sm text-warn">{data.summary.unpricedLineCount} dòng kiểm kê thiếu giá bán. Chưa thể tính đầy đủ doanh thu ước tính và tỷ lệ; phần đã định giá chưa phải tổng đầy đủ.</p>}
        <p className="text-sm text-ink-muted">{data.summary.paidCount} hóa đơn · {data.summary.countDocumentCount} phiếu kiểm kê · {data.summary.unrecordedLineCount} dòng · {data.summary.unrecordedProductCount} sản phẩm kiểm kê</p>
        {data.summary.paidCount + data.summary.unrecordedLineCount === 0 && <p className="text-sm text-ink-muted">Không có chứng từ phù hợp trong kỳ.</p>}
      </section>
      <div className="max-w-prose space-y-2 text-sm text-ink-muted"><p>Ước tính theo giá bán lẻ hiện tại; đổi giá có thể đổi ước tính kỳ cũ.</p><p>Chỉ số từ hóa đơn đã nhận tiền và kiểm kê duyệt trong kỳ; không xác định ngày bán thực tế của phần chưa ghi nhận. Tỷ lệ 100% không chứng minh mọi lượt bán đã được ghi đủ.</p></div>
      <section aria-label="Tỷ lệ từng ngày" className="space-y-3"><h2 className="font-semibold">Từng ngày</h2><p className="max-w-prose text-sm text-ink-muted">Mỗi phiếu và sản phẩm chỉ đếm một lần trong phạm vi đang xem; không cộng số sản phẩm các ngày thành toàn kỳ.</p>
        {days.length === 0 ? <div className="flex flex-col items-center gap-3 py-6"><p>Trang này vượt quá danh sách hiện tại.</p><button className={button} onClick={() => move(1)}>Về trang 1</button></div> : <DataTable caption={`Tỷ lệ ghi nhận từng ngày, trang ${page}`} rows={days} columns={columns} rowKey={d => d.date} renderCard={d => <><span className="font-semibold">{formatDate(d.date)}</span><span className="text-sm tabular-nums wrap-anywhere">Đã ghi: {money(d.totals.recordedRevenue)}</span><span className="text-sm tabular-nums wrap-anywhere">Chưa ghi (ước tính): {money(d.totals.unrecordedRevenue)}</span><span className="text-sm tabular-nums wrap-anywhere">Tỷ lệ: {rate(d.totals)}</span><span className="text-sm">{d.totals.paidCount} hóa đơn / {d.totals.countDocumentCount} phiếu kiểm kê</span><span className="text-sm text-ink-muted wrap-anywhere">{notes(d.totals)}</span></>} />}
      </section>
      <nav aria-label="Phân trang tỷ lệ ghi nhận" className="flex flex-wrap items-center gap-3"><button className={button} disabled={page <= 1} onClick={() => move(page - 1)}>Trước</button><span className="text-sm tabular-nums">Trang {page}/{pages}</span><button className={button} disabled={page >= pages} onClick={() => move(page + 1)}>Sau</button><span className="text-sm text-ink-muted">31 ngày/trang</span></nav>
    </>}
    <details className="max-w-prose text-sm text-ink-muted"><summary className="min-h-12 cursor-pointer py-3 font-semibold focus-visible:outline-2 focus-visible:outline-brand-500">Cách tính và phạm vi dữ liệu</summary><div className="mt-2 space-y-2"><p>R là tổng hóa đơn paid theo ngày nhận tiền, kể cả hàng chưa khai báo và hóa đơn 0đ. Hóa đơn đã hủy bị loại khỏi kỳ nhận tiền gốc.</p><p>U là lượng thiếu được gán bán không ghi nhận trong kiểm kê đã duyệt nhân giá bán đơn vị cơ sở hiện hành, theo ngày duyệt. Không cộng các bút toán cân bằng lô, không dùng giá vốn và không phân bổ sai lệch về nhân viên hay ngày bán chưa biết.</p><p>Giá bán 0đ đã biết khác với thiếu giá. Thiếu giá làm tỷ lệ chưa xác định; tổng R + U bằng 0 thì chưa có doanh thu để tính. Tổng dùng tính tỷ lệ bao gồm ước tính, không phải toàn bộ tiền đã thu.</p></div></details>
  </div>
}

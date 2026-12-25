import { ExportExcel } from '../ExportExcel'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowClockwiseIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import type { RevenueDayResponse, RevenueEmployeeResponse } from '../../../api/report'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { ChoiceChips } from '../../../components/ui/ChoiceChips'
import { formatDate, formatDateTime, formatMoney, todayInVietnam } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useRevenue } from '../hooks/useReport'
import { revenueSchema, type RevenueRange } from '../schemas/revenueSchema'

const dailyColumns: DataColumn<RevenueDayResponse>[] = [
  { header: 'Ngày nhận tiền', cell: row => formatDate(row.date) },
  { header: 'Hóa đơn', cell: row => row.totals.paidCount, align: 'right' },
  { header: 'Tiền mặt', cell: row => formatMoney(row.totals.cashRevenue), align: 'right' },
  { header: 'Chuyển khoản', cell: row => formatMoney(row.totals.transferRevenue), align: 'right' },
  { header: 'Doanh thu', cell: row => <span className="font-semibold">{formatMoney(row.totals.revenue)}</span>, align: 'right' },
]
const employeeColumns: DataColumn<RevenueEmployeeResponse>[] = [
  { header: 'Người lập hóa đơn', cell: row => <span className="whitespace-normal break-words">{row.userName}</span> },
  { header: 'Hóa đơn', cell: row => row.totals.paidCount, align: 'right' },
  { header: 'Tiền mặt', cell: row => formatMoney(row.totals.cashRevenue), align: 'right' },
  { header: 'Chuyển khoản', cell: row => formatMoney(row.totals.transferRevenue), align: 'right' },
  { header: 'Doanh thu', cell: row => <span className="font-semibold">{formatMoney(row.totals.revenue)}</span>, align: 'right' },
]
const inputClass = 'h-12 w-full rounded-lg border border-line bg-surface px-3 text-base focus:border-brand-600 focus:outline-2 focus:outline-brand-500/40'
const buttonClass = 'min-h-12 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500'

// SC-14: khoảng đã áp dụng nằm trong URL; form là bản chọn trước khi bấm Xem báo cáo.
export function RevenuePage() {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const today = todayInVietnam()
  const range = { from: search.get('from') ?? `${today.slice(0, 8)}01`, to: search.get('to') ?? today }
  const valid = revenueSchema.safeParse(range).success
  const form = useForm<RevenueRange>({ resolver: zodResolver(revenueSchema), values: range })
  const report = useRevenue(valid ? range : undefined)
  const [view, setView] = useState<'days' | 'employees'>('days')
  const [paging, setPaging] = useState({ key: '', page: 1 })
  if (!owner) return <p role="alert">Báo cáo doanh thu chỉ dành cho chủ tiệm.</p>
  const data = report.data
  const apply = (value: RevenueRange) => {
    form.reset(value)
    setSearch({ from: value.from, to: value.to })
  }
  const rangeKey = `${range.from}/${range.to}`
  const page = paging.key === rangeKey ? paging.page : 1
  const dailyRows = data?.days.slice((page - 1) * 31, page * 31) ?? []
  const pageCount = Math.ceil((data?.days.length ?? 0) / 31)

  return <div className="flex flex-col gap-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">Báo cáo doanh thu</h1>{data && <ExportExcel data={data} />}
      <Link to="/bao-cao/ton-that" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổn thất</Link><Link to="/bao-cao/gia-tri-ton" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Giá trị tồn</Link><Link to="/bao-cao/lai-gop" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Lãi gộp</Link>
      <Link to="/bao-cao/ban-chay" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Bán chạy</Link>
      <Link to="/bao-cao/ton-lau" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tồn lâu</Link>
      <Link to="/tong-quan" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổng quan hôm nay</Link>
    </div>
    <form onSubmit={form.handleSubmit(apply)} noValidate className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start gap-4">
        {(['from', 'to'] as const).map(name => <div key={name} className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-60">
          <label htmlFor={`revenue-${name}`} className="text-sm font-semibold">{name === 'from' ? 'Từ ngày' : 'Đến ngày'}</label>
          <input id={`revenue-${name}`} type="date" max={today} {...form.register(name)} aria-invalid={!!form.formState.errors[name]}
            aria-describedby={form.formState.errors[name] ? `revenue-${name}-error` : 'revenue-range-hint'} className={inputClass} />
          {form.formState.errors[name] && <p id={`revenue-${name}-error`} role="alert" className="text-sm text-bad">{form.formState.errors[name]?.message}</p>}
        </div>)}
        <button type="submit" className="min-h-12 self-end rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">Xem báo cáo</button>
      </div>
      <p id="revenue-range-hint" className="text-sm text-ink-muted">Tính cả hai ngày đã chọn, tối đa 366 ngày. Nhận tiền theo giờ Việt Nam.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={() => apply({ from: today, to: today })}>Hôm nay</button>
        <button type="button" className={buttonClass} onClick={() => apply({ from: new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10), to: today })}>7 ngày qua</button>
        <button type="button" className={buttonClass} onClick={() => apply({ from: `${today.slice(0, 8)}01`, to: today })}>Tháng này</button>
      </div>
    </form>
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải báo cáo doanh thu…' : report.isError ? 'Không tải được báo cáo doanh thu. Hãy thử lại.' : data ? `Đã tải báo cáo từ ${formatDate(data.from)} đến ${formatDate(data.to)}, ${data.summary.paidCount} hóa đơn, tổng ${formatMoney(data.summary.revenue)}.` : ''}</p>
    {!valid && <p role="alert" className="text-bad">Khoảng ngày trong địa chỉ chưa hợp lệ. Chọn lại ngày rồi bấm Xem báo cáo.</p>}
    {valid && report.isPending && <p role="status" className="py-6 text-ink-muted">Đang tải báo cáo doanh thu…</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4">
      <p className="min-w-0 flex-1 text-bad">Không tải được báo cáo. {report.error.message}{data ? ' Dữ liệu bên dưới là lần tải thành công gần nhất.' : ''}</p>
      <button type="button" disabled={report.isFetching} className={`${buttonClass} disabled:opacity-60`} onClick={() => void report.refetch()}>Thử lại</button>
    </div>}
    {valid && data && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Từ {formatDate(data.from)} đến {formatDate(data.to)}</h2>
          <p className="mt-1 text-sm text-ink-muted tabular-nums">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p></div>
        <button type="button" disabled={report.isFetching} className={`${buttonClass} flex items-center gap-2 disabled:opacity-60`} onClick={() => void report.refetch()}><ArrowClockwiseIcon size="1.25em" aria-hidden="true" />{report.isFetching ? 'Đang tải…' : 'Làm mới'}</button>
      </div>
      <dl className="grid gap-x-6 divide-y divide-line rounded-xl border border-line bg-surface px-4 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        {[
          ['Tổng doanh thu', formatMoney(data.summary.revenue)], ['Hóa đơn đã thanh toán', data.summary.paidCount],
          [`Tiền mặt · ${data.summary.cashCount} hóa đơn`, formatMoney(data.summary.cashRevenue)],
          [`Chuyển khoản · ${data.summary.transferCount} hóa đơn`, formatMoney(data.summary.transferRevenue)],
        ].map(([label, value]) => <div key={label} className="py-4"><dt className="text-sm text-ink-muted">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>)}
      </dl>
      <p className="max-w-prose text-sm text-ink-muted">Chỉ tính hóa đơn đã thanh toán còn hiệu lực theo ngày nhận tiền. Hủy sau đó điều chỉnh ngày nhận tiền gốc. Nhân viên là người lập hóa đơn; tên hiển thị theo tài khoản hiện tại, kể cả đã khóa. Đây là doanh thu ghi nhận, chưa phải báo cáo dòng tiền hoặc lãi gộp.</p>
      {data.summary.paidCount === 0 && <p role="status" className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-ink-muted">Không có hóa đơn đã thanh toán còn hiệu lực trong khoảng ngày này.</p>}
      {data.summary.paidCount > 0 && <ChoiceChips label="Phân tích doanh thu" value={view} onChange={value => setView(value || 'days')}
        choices={[{ value: 'days', label: 'Theo ngày' }, { value: 'employees', label: 'Theo người lập' }]} />}
      {data.summary.paidCount > 0 && view === 'days' && <section aria-labelledby="revenue-days" className="flex flex-col gap-3">
        <h2 id="revenue-days" className="text-lg font-semibold">Theo ngày nhận tiền</h2>
        <p className="text-sm text-ink-muted tabular-nums" role="status">Ngày {(page - 1) * 31 + 1}–{Math.min(page * 31, data.days.length)} / {data.days.length} ngày</p>
        <DataTable caption="Doanh thu từng ngày, từ ngày đầu đến ngày cuối" rows={dailyRows} columns={dailyColumns} rowKey={row => row.date}
          renderCard={row => <><span className="flex flex-wrap justify-between gap-2 font-semibold tabular-nums"><span>{formatDate(row.date)}</span><span>{formatMoney(row.totals.revenue)}</span></span>
            <span className="text-sm text-ink-muted tabular-nums">{row.totals.paidCount} hóa đơn · Tiền mặt {formatMoney(row.totals.cashRevenue)} · Chuyển khoản {formatMoney(row.totals.transferRevenue)}</span></>} />
        {pageCount > 1 && <div className="flex items-center justify-between gap-3" aria-label="Phân trang theo ngày">
          <button type="button" className={`${buttonClass} disabled:opacity-60`} disabled={page === 1} onClick={() => setPaging({ key: rangeKey, page: page - 1 })}>Trang trước</button>
          <span className="text-sm tabular-nums">{page} / {pageCount}</span>
          <button type="button" className={`${buttonClass} disabled:opacity-60`} disabled={page === pageCount} onClick={() => setPaging({ key: rangeKey, page: page + 1 })}>Trang sau</button>
        </div>}
      </section>}
      {data.employees.length > 0 && view === 'employees' && <section aria-labelledby="revenue-employees" className="flex flex-col gap-3">
        <h2 id="revenue-employees" className="text-lg font-semibold">Theo người lập hóa đơn</h2>
        <DataTable caption="Doanh thu theo người lập hóa đơn, doanh thu cao nhất trước" rows={data.employees} columns={employeeColumns} rowKey={row => row.userId}
          renderCard={row => <><span className="flex flex-wrap justify-between gap-2 font-semibold"><span className="min-w-0 break-words">{row.userName}</span><span className="tabular-nums">{formatMoney(row.totals.revenue)}</span></span>
            <span className="text-sm text-ink-muted tabular-nums">{row.totals.paidCount} hóa đơn · Tiền mặt {formatMoney(row.totals.cashRevenue)} · Chuyển khoản {formatMoney(row.totals.transferRevenue)}</span></>} />
      </section>}
    </>}
  </div>
}

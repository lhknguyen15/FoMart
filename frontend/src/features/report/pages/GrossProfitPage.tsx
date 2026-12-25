import { ExportExcel } from '../ExportExcel'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import type { GrossProfitGroupResponse } from '../../../api/report'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { ChoiceChips } from '../../../components/ui/ChoiceChips'
import { formatDate, formatDateTime, formatMoney, todayInVietnam } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useGrossProfit } from '../hooks/useReport'
import { revenueSchema, type RevenueRange } from '../schemas/revenueSchema'

const button = 'min-h-12 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'
const input = 'h-12 min-w-0 w-full rounded-lg border border-line bg-surface px-3 text-base focus:outline-2 focus:outline-brand-500'
const columns: DataColumn<GrossProfitGroupResponse>[] = [
  { header: 'Tên', cell: g => <span className="block max-w-64 whitespace-normal wrap-anywhere">{g.name}</span> },
  { header: 'Tình trạng', cell: g => <span className="whitespace-normal">{g.totals.isComplete ? 'Đầy đủ giá vốn' : `Chưa xác định đầy đủ · ${g.totals.unknownLineCount} dòng / ${formatMoney(g.totals.unknownRevenue)} doanh thu thiếu vốn`}</span> },
  { header: 'Doanh thu', cell: g => formatMoney(g.totals.revenue), align: 'right' },
  { header: 'Vốn phần biết', cell: g => g.totals.unknownLineCount === g.totals.lineCount ? 'Chưa có phần biết vốn' : formatMoney(g.totals.knownCost), align: 'right' },
  { header: 'Lãi phần biết', cell: g => g.totals.unknownLineCount === g.totals.lineCount ? 'Chưa có phần biết vốn' : formatMoney(g.totals.knownProfit), align: 'right' },
]

// Test-first: không dùng partial profit như lãi toàn bộ, kể cả dòng thiếu vốn có doanh thu 0.
export function GrossProfitPage() {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const today = todayInVietnam()
  const range = { from: search.get('from') ?? `${today.slice(0, 8)}01`, to: search.get('to') ?? today }
  const valid = revenueSchema.safeParse(range).success
  const form = useForm<RevenueRange>({ resolver: zodResolver(revenueSchema), values: range })
  const draft = useWatch({ control: form.control })
  const report = useGrossProfit(valid ? range : undefined)
  const [view, setView] = useState<'products' | 'categories'>('products')
  const [paging, setPaging] = useState({ key: '', page: 1 })
  if (!owner) return <p role="alert">Báo cáo lãi gộp chỉ dành cho chủ tiệm.</p>
  const data = report.data
  const key = `${range.from}/${range.to}/${view}`
  const groups = data?.[view] ?? []
  const pageCount = Math.ceil(groups.length / 30)
  if (paging.key !== key) setPaging({ key, page: 1 })
  const page = Math.min(paging.key === key ? paging.page : 1, Math.max(1, pageCount))
  const rows = groups.slice((page - 1) * 30, page * 30)
  const adjustment = view === 'products' ? data?.productAdjustment : data?.categoryAdjustment
  const apply = (value: RevenueRange) => { form.reset(value); setSearch({ from: value.from, to: value.to }) }

  return <div className="flex min-w-0 flex-col gap-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Lãi gộp</h1>{data && <ExportExcel data={data} />}
      <div className="flex flex-wrap gap-4"><Link to="/bao-cao/ton-that" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổn thất</Link><Link to="/bao-cao/gia-tri-ton" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Giá trị tồn</Link><Link to="/bao-cao/doanh-thu" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Doanh thu</Link>
        <Link to="/bao-cao/ban-chay" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Bán chạy</Link>
        <Link to="/bao-cao/ton-lau" className="flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tồn lâu</Link></div></div>
    <form noValidate onSubmit={form.handleSubmit(apply)} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {(['from', 'to'] as const).map(name => <div key={name} className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-60">
          <label className="text-sm font-semibold" htmlFor={`gp-${name}`}>{name === 'from' ? 'Từ ngày' : 'Đến ngày'}</label>
          <input id={`gp-${name}`} type="date" max={today} {...form.register(name)} className={input}
            aria-invalid={!!form.formState.errors[name]} aria-describedby={`gp-hint gp-${name}-preview${form.formState.errors[name] ? ` gp-${name}-error` : ''}`} />
          <p id={`gp-${name}-preview`} className="text-sm text-ink-muted tabular-nums">{draft[name] && /^\d{4}-\d{2}-\d{2}$/.test(draft[name]) ? `Ngày đã chọn: ${formatDate(draft[name])}` : 'Chọn ngày để xem theo dạng ngày/tháng/năm.'}</p>
          {form.formState.errors[name] && <p role="alert" id={`gp-${name}-error`} className="text-sm text-bad">{form.formState.errors[name]?.message}</p>}
        </div>)}
        <button type="submit" className="min-h-12 rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:mt-6">Xem báo cáo</button>
      </div>
      <p id="gp-hint" className="text-sm text-ink-muted">Ngày nhận tiền theo giờ Việt Nam, tính cả hai ngày, tối đa 366 ngày.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => apply({ from: today, to: today })}>Hôm nay</button>
        <button type="button" className={button} onClick={() => apply({ from: new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10), to: today })}>7 ngày qua</button>
        <button type="button" className={button} onClick={() => apply({ from: `${today.slice(0, 8)}01`, to: today })}>Tháng này</button>
      </div>
    </form>
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải lãi gộp…' : report.isError ? 'Không tải được lãi gộp.' : data ? `Đã tải báo cáo từ ${formatDate(data.from)} đến ${formatDate(data.to)}, ${data.summary.paidCount} hóa đơn.` : ''}</p>
    {!valid && <p role="alert" className="text-bad">Khoảng ngày trong địa chỉ chưa hợp lệ. Chọn lại ngày rồi bấm Xem báo cáo.</p>}
    {valid && report.isPending && <p className="py-6 text-ink-muted">Đang tải báo cáo lãi gộp…</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4">
      <p className="min-w-0 flex-1 text-bad">Không tải được báo cáo. {report.error.message}{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p>
      <button type="button" className={button} disabled={report.isFetching} onClick={() => void report.refetch()}>Thử lại</button>
    </div>}
    {valid && data && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><div>
        <h2 className="text-lg font-semibold">Từ {formatDate(data.from)} đến {formatDate(data.to)}</h2>
        <p className="text-sm text-ink-muted tabular-nums">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p>
      </div><button type="button" className={button} disabled={report.isFetching} onClick={() => void report.refetch()}>{report.isFetching ? 'Đang tải…' : 'Làm mới'}</button></div>
      <section aria-labelledby="gp-summary" className="rounded-xl border border-line bg-surface p-4">
        <h2 id="gp-summary" className="text-lg font-semibold">Toàn bộ hóa đơn hợp lệ</h2>
        <dl className="mt-3 flex flex-col divide-y divide-line">
          <div className="flex flex-wrap justify-between gap-2 py-3"><dt>Doanh thu tất cả</dt><dd className="font-semibold tabular-nums">{formatMoney(data.summary.revenue)}</dd></div>
          <div className="flex flex-wrap justify-between gap-2 py-3"><dt>Giá vốn toàn bộ</dt><dd className="tabular-nums">{data.summary.cost === null ? 'Chưa xác định đầy đủ' : formatMoney(data.summary.cost)}</dd></div>
          <div className="flex flex-wrap justify-between gap-2 py-3"><dt>Lãi gộp toàn bộ</dt><dd data-testid="full-profit" className="font-semibold tabular-nums">{data.summary.profit === null ? 'Chưa xác định đầy đủ' : formatMoney(data.summary.profit)}</dd></div>
        </dl>
        {!data.summary.isComplete && <p data-testid="unknown-revenue" className="mt-3 text-warn tabular-nums">{data.summary.unknownLineCount} dòng / {formatMoney(data.summary.unknownRevenue)} doanh thu chưa biết giá vốn. Lãi bên dưới chỉ thuộc phần đã biết vốn.</p>}
      </section>
      <section aria-labelledby="gp-known" className="rounded-xl border border-line bg-surface p-4">
        <h2 id="gp-known" className="text-lg font-semibold">Phần đã biết vốn</h2>
        <dl className="mt-3 grid gap-4 sm:grid-cols-3">
          <div><dt className="text-sm text-ink-muted">Doanh thu phần biết vốn</dt><dd className="mt-1 font-semibold tabular-nums">{formatMoney(data.summary.knownRevenue)}</dd></div>
          <div><dt className="text-sm text-ink-muted">Giá vốn phần biết</dt><dd className="mt-1 font-semibold tabular-nums">{formatMoney(data.summary.knownCost)}</dd></div>
          <div><dt className="text-sm text-ink-muted">Lãi phần đã biết vốn</dt><dd data-testid="known-profit" className="mt-1 font-semibold tabular-nums">{formatMoney(data.summary.knownProfit)}</dd></div>
        </dl>
      </section>
      <p className="max-w-prose text-sm text-ink-muted">Loại hóa đơn chờ và đã hủy. Giá vốn là snapshot lúc bán; vốn thiếu không được coi là 0. Tên và nhóm hàng theo danh mục hiện tại, kể cả sản phẩm ngừng bán. Đây là lãi gộp ghi nhận, chưa trừ chi phí vận hành.</p>
      {data.summary.paidCount === 0 ? <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-ink-muted">Không có hóa đơn đã thanh toán còn hiệu lực trong khoảng ngày này.</p> : <>
        <ChoiceChips label="Cách xem" value={view} choices={[{ value: 'products', label: 'Theo sản phẩm' }, { value: 'categories', label: 'Theo nhóm hàng' }]} onChange={value => setView(value || 'products')} />
        <DataTable caption={view === 'products' ? 'Lãi gộp theo sản phẩm' : 'Lãi gộp theo nhóm hàng'} rows={rows} columns={columns} rowKey={g => `${g.kind}/${g.id}`}
          renderCard={g => <><span className="font-semibold wrap-anywhere">{g.name}</span>
            <span className={`text-sm ${g.totals.isComplete ? 'text-ink-muted' : 'text-warn'}`}>{g.totals.isComplete ? 'Đầy đủ giá vốn' : `Chưa xác định đầy đủ · ${g.totals.unknownLineCount} dòng / ${formatMoney(g.totals.unknownRevenue)} doanh thu thiếu vốn`}</span>
            <span className="text-sm tabular-nums">Doanh thu {formatMoney(g.totals.revenue)}{g.totals.unknownLineCount === g.totals.lineCount ? ' · Chưa có phần biết vốn' : ` · Vốn phần biết ${formatMoney(g.totals.knownCost)} · Lãi phần biết ${formatMoney(g.totals.knownProfit)}`}</span></>} />
        <p role="status" className="text-sm text-ink-muted tabular-nums">Đang xem {view === 'products' ? 'theo sản phẩm' : 'theo nhóm hàng'}, {groups.length} nhóm, trang {page}/{Math.max(1, pageCount)}.</p>
        {adjustment && (adjustment.cost !== 0 || adjustment.profit !== 0) && <p data-testid="rounding" className="text-sm text-ink-muted tabular-nums">Chênh lệch làm tròn so với tổng các nhóm: giá vốn {formatMoney(adjustment.cost)}, lãi {formatMoney(adjustment.profit)}. Tổng báo cáo cộng số chính xác trước khi làm tròn.</p>}
        {pageCount > 1 && <div className="flex flex-wrap items-center justify-between gap-2" aria-label="Phân trang">
          <button type="button" disabled={page === 1} className={button} onClick={() => setPaging({ key, page: page - 1 })}>Trang trước</button>
          <span role="status" className="text-sm tabular-nums">{page} / {pageCount} · {groups.length} nhóm</span>
          <button type="button" disabled={page >= pageCount} className={button} onClick={() => setPaging({ key, page: page + 1 })}>Trang sau</button>
        </div>}
      </>}
    </>}
  </div>
}

import { ExportExcel } from '../ExportExcel'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigationType, useSearchParams } from 'react-router'
import type { LossGroup, LossItemResponse } from '../../../api/report'
import { DataTable, type DataColumn } from '../../../components/ui/DataTable'
import { formatDate, formatDateTime, todayInVietnam } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useLoss } from '../hooks/useReport'
import { revenueSchema, type RevenueRange } from '../schemas/revenueSchema'

const button = 'min-h-12 rounded-xl border border-line bg-surface px-4 font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'
const input = 'h-12 min-w-0 w-full rounded-lg border border-line bg-surface px-3 text-base focus:outline-2 focus:outline-brand-500'
const integer = new Intl.NumberFormat('vi-VN')
const money = (value: string | null) => value === null ? 'Chưa xác định đầy đủ' : `${integer.format(BigInt(value))}đ`
const quantity = (value: string | null, unit: string | null) => value === null ? '—' : `${integer.format(BigInt(value))} ${unit}`
const notes = (item: LossItemResponse) => [item.totals.unknownCostLineCount > 0 ? `Thiếu giá vốn ở ${item.totals.unknownCostLineCount} dòng` : '', item.totals.unattributedLineCount > 0 ? `Thiếu căn cứ ở ${item.totals.unattributedLineCount} dòng` : ''].filter(Boolean).join(' · ') || '—'
const views: { value: LossGroup; label: string }[] = [{ value: 'reason', label: 'Lý do' }, { value: 'product', label: 'Sản phẩm' }, { value: 'location', label: 'Vị trí' }]
const positive = (s: string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s) >= 1 && Number(s) <= 2147483647

export function LossPage() {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const [search, setSearch] = useSearchParams()
  const navigation = useNavigationType()
  const today = todayInVietnam()
  const from = search.get('from') ?? `${today.slice(0, 8)}01`, to = search.get('to') ?? today
  const groupText = search.get('groupBy') ?? 'reason', pageText = search.get('page') ?? '1', sizeText = search.get('pageSize') ?? '25'
  const rangeValid = revenueSchema.safeParse({ from, to }).success
  const groupValid = views.some(v => v.value === groupText)
  const valid = rangeValid && groupValid && positive(pageText) && ['25', '50'].includes(sizeText)
  const groupBy = groupText as LossGroup, page = Number(pageText), pageSize = Number(sizeText)
  const form = useForm<RevenueRange>({ resolver: zodResolver(revenueSchema), values: { from, to } })
  const draft = useWatch({ control: form.control })
  const { reset } = form
  useEffect(() => { if (navigation === 'POP') reset({ from, to }) }, [from, to, groupText, pageText, sizeText, navigation, reset])
  const report = useLoss(valid ? { from, to, groupBy, page, pageSize } : undefined)
  const data = report.data
  const key = `${from}/${to}/${groupText}/${pageText}/${sizeText}`
  const refreshing = useRef<string | null>(null)
  useEffect(() => {
    if (refreshing.current !== key || report.isFetching) return
    refreshing.current = null
    if (!report.isError && data && page > 1 && page > data.totalPages)
      setSearch({ from, to, groupBy, page: '1', pageSize: sizeText }, { replace: true })
  }, [key, report.isFetching, report.isError, data, page, from, to, groupBy, sizeText, setSearch])
  if (!owner) return <p role="alert">Báo cáo tổn thất chỉ dành cho chủ tiệm.</p>
  const apply = (range: RevenueRange) => { reset(range); setSearch({ ...range, groupBy: groupValid ? groupBy : 'reason', page: '1', pageSize: ['25', '50'].includes(sizeText) ? sizeText : '25' }) }
  const selectView = (view: LossGroup) => setSearch({ from, to, groupBy: view, page: '1', pageSize: ['25', '50'].includes(sizeText) ? sizeText : '25' })
  const movePage = (next: number) => setSearch({ from, to, groupBy, page: String(next), pageSize: sizeText })
  const refresh = () => { refreshing.current = key; void report.refetch() }
  const columns: DataColumn<LossItemResponse>[] = [
    { header: views.find(v => v.value === groupBy)?.label ?? 'Nhóm', cell: item => <><span className="block max-w-64 whitespace-normal wrap-anywhere font-semibold">{item.name}</span>{item.id !== null && <span className="block text-sm text-ink-muted">#{item.id}</span>}</> },
    ...(groupBy === 'product' ? [{ header: 'Lượng mất / Chưa định giá', cell: (item: LossItemResponse) => <><span className="block">{quantity(item.baseQty, item.baseUnitName)}</span><span className="block text-sm text-ink-muted">Chưa định giá: {quantity(item.unknownBaseQty, item.baseUnitName)}</span></>, className: 'whitespace-normal! wrap-anywhere tabular-nums', align: 'right' as const }] : []),
    { header: 'Phần đã biết giá vốn', cell: item => money(item.totals.knownLoss), className: 'whitespace-normal! wrap-anywhere tabular-nums', align: 'right' },
    { header: 'Tổn thất đầy đủ', cell: item => money(item.totals.loss), className: 'whitespace-normal! wrap-anywhere tabular-nums', align: 'right' },
    { header: 'Dòng / Chứng từ', cell: item => `${item.totals.lineCount} / ${item.totals.documentCount}`, align: 'right' },
    { header: 'Lưu ý', cell: notes, className: 'max-w-56 whitespace-normal! wrap-anywhere' },
  ]
  return <div className="min-w-0 space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">Tổn thất</h1>{data && <ExportExcel data={data} />}<p className="mt-2 max-w-prose text-ink-muted">Hàng hủy và chênh lệch kiểm kê được phân loại là tổn thất, theo ngày duyệt.</p></div><Link className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline" to="/bao-cao/gia-tri-ton">Giá trị tồn</Link></header>
    <form noValidate onSubmit={form.handleSubmit(apply)} className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">{(['from', 'to'] as const).map(name => <div key={name} className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-60"><label className="text-sm font-semibold" htmlFor={`ls-${name}`}>{name === 'from' ? 'Từ ngày' : 'Đến ngày'}</label><input id={`ls-${name}`} type="date" max={today} {...form.register(name)} className={input} aria-invalid={!!form.formState.errors[name]} aria-describedby={`ls-hint ls-${name}-preview${form.formState.errors[name] ? ` ls-${name}-error` : ''}`} /><p id={`ls-${name}-preview`} className="text-sm text-ink-muted tabular-nums">{draft[name] && /^\d{4}-\d{2}-\d{2}$/.test(draft[name]) ? `Ngày đã chọn: ${formatDate(draft[name])}` : 'Chọn ngày hợp lệ.'}</p>{form.formState.errors[name] && <p role="alert" id={`ls-${name}-error`} className="text-sm text-bad">{form.formState.errors[name]?.message}</p>}</div>)}<button type="submit" className="min-h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:mt-6">Xem báo cáo</button></div>
      <p id="ls-hint" className="max-w-prose text-sm text-ink-muted">Ngày duyệt theo giờ Việt Nam, tính cả hai ngày, tối đa 366 ngày.</p>
      {rangeValid && (draft.from !== from || draft.to !== to) && <p className="text-sm text-ink-muted">Đang xem {formatDate(from)}–{formatDate(to)}. Nhấn Xem báo cáo để áp dụng ngày đã chọn.</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => apply({ from: today, to: today })}>Hôm nay</button><button type="button" className={button} onClick={() => apply({ from: new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10), to: today })}>7 ngày qua</button><button type="button" className={button} onClick={() => apply({ from: `${today.slice(0, 8)}01`, to: today })}>Tháng này</button></div>
    </form>
    <div role="group" aria-label="Xem theo" className="flex flex-wrap gap-2">{views.map(v => <button key={v.value} className={`${button} aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-700`} aria-pressed={valid && groupBy === v.value} onClick={() => selectView(v.value)}>{v.label}</button>)}</div>
    {!valid && <p role="alert" className="text-bad">Bộ lọc trong địa chỉ chưa hợp lệ. Chọn cách xem hoặc chọn lại ngày rồi bấm Xem báo cáo.</p>}
    <p role="status" className="sr-only">{!valid ? '' : report.isFetching ? 'Đang tải tổn thất…' : report.isError ? 'Không tải được báo cáo.' : data ? `Có ${data.totalCount} nhóm. Đang hiển thị ${data.items.length} nhóm, trang ${page}/${Math.max(1, data.totalPages)}.` : ''}</p>
    {valid && report.isPending && <p className="text-ink-muted">Đang tải tổn thất…</p>}
    {valid && data && report.isFetching && <p className="text-sm text-ink-muted">Đang cập nhật… Số liệu bên dưới là lần tải thành công gần nhất.</p>}
    {valid && report.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad bg-surface p-4"><p className="min-w-0 flex-1">Không tải được báo cáo. {report.error.message}{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p><button className={button} disabled={report.isFetching} onClick={refresh}>Thử lại</button></div>}
    {valid && data && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Đang xem {formatDate(data.from)}–{formatDate(data.to)}</h2><p className="mt-1 text-sm text-ink-muted">Cập nhật {formatDateTime(data.updatedAt)} (giờ Việt Nam)</p></div><button className={button} disabled={report.isFetching} onClick={refresh}>Làm mới</button></div>
      <section aria-label="Tổn thất toàn kỳ" className="space-y-4 rounded-xl border border-line bg-surface p-4"><h2 className="font-semibold">Toàn kỳ</h2><dl className="space-y-3"><div><dt className="text-sm text-ink-muted">Tổn thất đầy đủ</dt><dd data-testid="ls-full-loss" className="mt-1 text-xl font-bold tabular-nums wrap-anywhere">{money(data.summary.loss)}</dd></div><div><dt className="text-sm text-ink-muted">Phần đã biết giá vốn</dt><dd data-testid="ls-known-loss" className="font-semibold tabular-nums wrap-anywhere">{money(data.summary.knownLoss)}</dd></div></dl>
        {!data.summary.isComplete && <div className="max-w-prose space-y-1 text-sm text-warn"><p>{data.summary.unknownLineCount} dòng chưa đầy đủ. Phần đã biết chưa phải tổng tổn thất đầy đủ.</p>{data.summary.unknownCostLineCount > 0 && <p>{data.summary.unknownCostLineCount} dòng thiếu giá vốn.</p>}{data.summary.unattributedLineCount > 0 && <p>{data.summary.unattributedLineCount} dòng thiếu căn cứ lịch sử.</p>}</div>}
        <p className="text-sm text-ink-muted">{data.summary.lineCount} dòng · {data.summary.documentCount} chứng từ · {data.summary.productCount} sản phẩm</p>
        <dl className="space-y-2 border-t border-line pt-3 text-sm">{data.sourceBreakdown.map(source => <div key={source.source} className="flex flex-wrap justify-between gap-x-6 gap-y-1"><dt className="font-semibold">{source.source === 'disposal' ? 'Xuất hủy' : 'Kiểm kê'}</dt><dd className="tabular-nums wrap-anywhere">Phần đã biết: {money(source.totals.knownLoss)} · {source.totals.isComplete ? 'Đầy đủ' : 'Chưa xác định đầy đủ'}</dd></div>)}</dl>
      </section>
      <p className="max-w-prose text-sm text-ink-muted">Một chứng từ có thể xuất hiện ở nhiều nhóm; không cộng số chứng từ các nhóm thành toàn kỳ.</p>
      {data.totalCount === 0 ? <p className="py-6 text-center text-ink-muted">Không có tổn thất được ghi nhận trong khoảng ngày này.</p> : data.items.length === 0 ? <div className="flex flex-col items-center gap-3 py-6"><p>Trang này vượt quá danh sách hiện tại.</p><button className={button} onClick={() => movePage(1)}>Về trang 1</button></div> :
        <DataTable caption={`Tổn thất theo ${views.find(v => v.value === groupBy)?.label.toLowerCase()}, trang ${page}`} rows={data.items} columns={columns} rowKey={item => item.key} renderCard={item => <><span className="font-semibold wrap-anywhere">{item.name}</span>{item.id !== null && <span className="text-sm text-ink-muted">#{item.id}</span>}{item.baseQty !== null && <><span className="text-sm tabular-nums wrap-anywhere">Lượng mất: {quantity(item.baseQty, item.baseUnitName)}</span><span className="text-sm tabular-nums wrap-anywhere">Chưa định giá: {quantity(item.unknownBaseQty, item.baseUnitName)}</span></>}<span className="text-sm tabular-nums wrap-anywhere">Phần đã biết: {money(item.totals.knownLoss)}</span><span className="text-sm tabular-nums wrap-anywhere">Tổn thất đầy đủ: {money(item.totals.loss)}</span><span className="text-sm">{item.totals.lineCount} dòng / {item.totals.documentCount} chứng từ</span>{notes(item) !== '—' && <span className="text-sm text-warn wrap-anywhere">{notes(item)}</span>}</>} />}
      <p className="max-w-prose text-sm text-ink-muted wrap-anywhere">Bù làm tròn mọi nhóm: {money(data.knownLossAdjustment)} (không phải riêng trang này). Cộng nhóm đã làm tròn và khoản bù bằng phần đã biết toàn kỳ.</p>
    </>}
    {valid && <div className="flex flex-wrap items-center justify-between gap-4"><label className="flex flex-col gap-1 text-sm font-semibold">Nhóm mỗi trang<select className={input} value={pageSize} onChange={e => setSearch({ from, to, groupBy, page: '1', pageSize: e.target.value })}><option value="25">25</option><option value="50">50</option></select></label>{data && <nav aria-label="Phân trang tổn thất" className="flex flex-wrap items-center gap-2"><button className={button} disabled={page <= 1 || report.isFetching} onClick={() => movePage(page - 1)}>Trước</button><span className="text-sm tabular-nums">Trang {page}/{Math.max(1, data.totalPages)}</span><button className={button} disabled={page >= data.totalPages || report.isFetching} onClick={() => movePage(page + 1)}>Sau</button></nav>}</div>}
    <details className="max-w-prose text-sm text-ink-muted"><summary className="min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-2 focus-visible:outline-brand-500">Cách tính và dữ liệu lịch sử</summary><div className="mt-2 space-y-2"><p>Chỉ hàng đã xuất hủy và kiểm kê giảm thuộc lý do thất thoát, không rõ hoặc điều chỉnh giảm khác. Hàng hết hạn còn trong kho chưa tự thành tổn thất; bán không ghi nhận không thuộc báo cáo này.</p><p>Không suy giá vốn từ các bút toán cân bằng lô. Dữ liệu cũ có thể chưa cho biết chắc giá vốn của phần hàng mất. Dòng chưa đủ căn cứ vẫn giữ số lượng mất nhưng chưa xác định đủ tổn thất. Không lấy giá vốn hiện tại thay lịch sử.</p><p>Giá vốn 0đ đã biết khác với chưa biết giá vốn. Tên và đơn vị theo danh mục hiện tại, kể cả ngừng bán; không cộng lượng mất khác đơn vị. Mỗi chứng từ và sản phẩm chỉ đếm một lần trong phạm vi đang xem; không cộng các nhóm để tạo tổng.</p></div></details>
  </div>
}

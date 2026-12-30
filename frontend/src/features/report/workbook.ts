import writeXlsxFile, { type Row, type Sheet, type FileContent } from 'write-excel-file/browser'
import { searchProducts } from '../../api/catalog'
import { getInventoryValue, getLoss, getSlowMoving, type BestSellersReportResponse,
  type GrossProfitReportResponse, type InventoryValueReportResponse, type LossReportResponse,
  type OverviewResponse, type RecordingRateReportResponse, type RevenueReportResponse,
  type SlowMovingReportResponse } from '../../api/report'
import { formatDateTime, stockDocumentLabels, todayInVietnam } from '../../lib/format'
import { getStockMoves } from '../../api/inventory'
import { useAuthStore } from '../../stores/useAuthStore'

export type ExportData = 'catalog' | OverviewResponse | RevenueReportResponse | BestSellersReportResponse |
  GrossProfitReportResponse | InventoryValueReportResponse | LossReportResponse | SlowMovingReportResponse |
  RecordingRateReportResponse | { kind: 'stock-card'; productId: number; name: string; unit: string; firstId: number; totalCount: number }

type Tab = Sheet<FileContent>
type Value = string | number | null
// Excel only preserves 15 significant digits. Keep longer integer strings as text.
function amount(value: string | null): Value {
  return value && /^-?\d{1,15}$/.test(value) ? Number(value) : value
}

function table(sheet: string, headers: string[], lines: Value[][]): Tab {
  const data: Row[] = [headers.map(value => ({ value, fontWeight: 'bold', color: '#FFFFFF', backgroundColor: '#0F6B54' }))]
  for (const line of lines) data.push(line.map(value => {
    if (value === null) return null
    if (typeof value === 'number') return { type: Number, value, format: '#,##0.##' }
    return { type: String, value }
  }))
  return { sheet, data, stickyRowsCount: 1, columns: headers.map((h, i) => ({
    width: Math.min(48, Math.max(15, h.length + 5, ...lines.slice(0, 100).map(row => String(row[i] ?? '').length + 3))),
  })) }
}

export async function pages<T>(load: (page: number) => Promise<{
  items: T[]; totalPages: number; totalCount: number
}>, key: (item: T) => string) {
  const first = await load(1)
  const rows = [...first.items]
  for (let page = 2; page <= first.totalPages; page++) {
    const next = await load(page)
    if (next.totalCount !== first.totalCount) throw Error('changed')
    rows.push(...next.items)
  }
  if (rows.length !== first.totalCount || new Set(rows.map(key)).size !== rows.length) throw Error('changed')
  return rows
}

async function sheets(d: ExportData, signal: AbortSignal): Promise<Tab[]> {
  if (d === 'catalog') {
    const products = await pages(page => searchProducts({ page, pageSize: 100 }, signal), p => String(p.id))
    return [table('Danh mục', ['Mã SP', 'Sản phẩm', 'Nhóm', 'Đơn vị cơ sở', 'Mã vạch', 'Giá bán (đ)', 'Tổng tồn', 'Tồn tối thiểu', 'Cần kiểm kê', 'Trạng thái'],
      products.map(p => [p.id, p.name, p.categoryName, p.baseUnitName, p.baseBarcode, p.baseSalePrice, p.totalStock, p.minStock,
        p.needsCount ? 'Có' : 'Không', p.status === 'active' ? 'Đang bán' : p.status === 'inactive' ? 'Ngừng bán' : 'Chưa hoàn chỉnh']))]
  }
  if ('kind' in d) {
    const moves = await pages(async page => {
      const result = await getStockMoves(d.productId, page, signal)
      if (result.totalCount !== d.totalCount || (page === 1 && result.items[0]?.id !== d.firstId)) throw Error('changed')
      return result
    }, move => String(move.id))
    return [table('Thẻ kho', ['Thời gian', 'Chứng từ', 'Loại', 'Vị trí', 'Số lô', 'Hạn dùng', 'Tăng', 'Giảm', 'Tồn sau', 'Người làm'],
      moves.map(m => [formatDateTime(m.createdAt), m.docCode, stockDocumentLabels[m.docType], m.locationName,
        m.lotNo, m.expiryDate, Math.max(0, m.qtyChange), Math.max(0, -m.qtyChange), m.balance, m.userName]))]
  }
  if ('sales' in d) {
    const a = d.attention
    return [table('Tổng quan', ['Chỉ tiêu', 'Giá trị'], [
      ['Ngày', d.date], ['Cập nhật', formatDateTime(d.updatedAt)], ['Doanh thu (đ)', d.sales.revenue], ['Hóa đơn đã trả', d.sales.paidCount],
      ['Tiền mặt (đ)', d.sales.cashRevenue], ['Chuyển khoản (đ)', d.sales.transferRevenue], ['Hóa đơn đã hủy', d.sales.cancelledCount],
      ['Chờ thanh toán', d.sales.pendingCount], ['Hàng sắp hết', a.lowStockProducts], ['Tồn âm', a.negativeStockProducts],
      ['Cần kiểm kê', a.needsCountProducts], ['Lô hết hạn', a.expiredLots], ['Lô sắp hết hạn', a.nearExpiryLots],
      ['Chờ duyệt xuất hủy', a.pendingDisposals], ['Chờ duyệt kiểm kê', a.pendingStockCounts],
    ])]
  }
  if ('employees' in d) {
    const fields = ['Hóa đơn', 'Tiền mặt (đ)', 'Chuyển khoản (đ)', 'Doanh thu (đ)']
    const totals = (t: typeof d.summary) => [t.paidCount, t.cashRevenue, t.transferRevenue, t.revenue]
    return [table('Doanh thu', ['Ngày', ...fields], [...d.days.map(r => [r.date, ...totals(r.totals)]), ['Tổng', ...totals(d.summary)]]),
      table('Nhân viên', ['Mã NV', 'Nhân viên', ...fields], d.employees.map(r => [r.userId, r.userName, ...totals(r.totals)]))]
  }
  if ('products' in d) {
    const group = (title: string, rows: typeof d.products, adjustment: typeof d.productAdjustment) =>
      table(title, ['Tên', 'Số dòng', 'Doanh thu (đ)', 'Giá vốn (đ)', 'Lãi gộp (đ)', 'Số dòng thiếu vốn', 'Lãi đã biết (đ)'],
        [...rows.map(({ name, totals: t }) => [name, t.lineCount, t.revenue, t.cost, t.profit, t.unknownLineCount, t.knownProfit]),
          ['Điều chỉnh làm tròn', null, null, adjustment.cost, adjustment.profit, null, null],
          ['Tổng', d.summary.lineCount, d.summary.revenue, d.summary.cost, d.summary.profit, d.summary.unknownLineCount, d.summary.knownProfit]])
    return [group('Lãi gộp theo hàng', d.products, d.productAdjustment), group('Theo nhóm', d.categories, d.categoryAdjustment)]
  }
  if ('metric' in d) return [table('Bán chạy', ['Hạng', 'Sản phẩm', 'Nhóm', 'Đơn vị', 'Số lượng', 'Doanh thu (đ)', 'Hóa đơn', 'Dòng thiếu số lượng'],
    d.items.map(r => [r.rank, r.name, r.categoryName, r.baseUnitName, amount(r.baseQty), amount(r.revenue), r.paidCount, r.unknownQuantityLineCount]))]
  if ('windowFrom' in d) {
    const rows = await pages(page => getSlowMoving(d.days, page, 50, signal), r => String(r.productId))
    return [table('Tồn lâu', ['Sản phẩm', 'Nhóm', 'Đơn vị', 'Số lượng', 'Bán lần cuối', 'Số ngày tồn', 'Có tồn âm'],
      rows.map(r => [r.name, r.categoryName, r.baseUnitName, amount(r.baseQty), r.lastPaidAt ? formatDateTime(r.lastPaidAt) : 'Chưa bán', r.idleDays, r.hasNegativeStock ? 'Có' : 'Không']))]
  }
  if ('sourceBreakdown' in d) {
    const rows = await pages(page => getLoss(d.from, d.to, d.groupBy, page, 50, signal), r => r.key)
    return [table('Tổn thất', ['Tên', 'Đơn vị', 'Số lượng', 'Chứng từ', 'Dòng chưa rõ', 'Tổn thất đã biết (đ)', 'Tổn thất (đ)'],
      rows.map(r => [r.name, r.baseUnitName, amount(r.baseQty), r.totals.documentCount, r.totals.unknownLineCount, amount(r.totals.knownLoss), amount(r.totals.loss)]))]
  }
  if ('knownValueAdjustment' in d) {
    const rows = await pages(page => getInventoryValue(d.groupBy, page, 50, signal), r => r.kind + '/' + r.id)
    return [table('Giá trị tồn', ['Tên', 'Đơn vị', 'Số lượng', 'Sản phẩm', 'Dòng thiếu vốn', 'Đã biết (đ)', 'Giá trị (đ)'],
      rows.map(r => [r.name, r.baseUnitName, amount(r.baseQty), r.totals.productCount, r.totals.unknownStockRowCount, amount(r.totals.knownValue), amount(r.totals.value)]))]
  }
  const rate = (t: typeof d.summary) => [amount(t.recordedRevenue), amount(t.unrecordedRevenue),
    amount(t.estimatedTotalRevenue), t.recordingRateBasisPoints === null ? null : t.recordingRateBasisPoints / 100, t.unpricedLineCount]
  return [table('Tỷ lệ ghi nhận', ['Ngày', 'Đã ghi (đ)', 'Chưa ghi (đ)', 'Ước tính (đ)', 'Tỷ lệ (%)', 'Dòng thiếu giá'],
    [...d.days.map(r => [r.date, ...rate(r.totals)]), ['Tổng', ...rate(d.summary)]])]
}

export async function downloadExcel(d: ExportData, signal: AbortSignal) {
  const session = useAuthStore.getState().session
  if (session?.user.role !== 'owner' || signal.aborted) return
  const tabs = await sheets(d, signal)
  const info: Value[][] = [['Xuất lúc', formatDateTime(new Date().toISOString())], ['Ô trống', 'Chưa xác định hoặc không áp dụng']]
  if (d !== 'catalog' && 'kind' in d) {
    info.push(['Mã sản phẩm', d.productId], ['Sản phẩm', d.name], ['Đơn vị cơ sở', d.unit],
      ['Số biến động', d.totalCount], ['Thứ tự', 'Mới nhất trước, giờ Việt Nam'])
  } else if (d !== 'catalog') {
    info.push(['Cập nhật trên màn hình', formatDateTime(d.updatedAt)])
    if ('from' in d) info.push(['Từ ngày', d.from], ['Đến ngày', d.to])
    if ('date' in d) info.push(['Ngày', d.date])
    if ('groupBy' in d) info.push(['Nhóm theo', { product: 'Sản phẩm', location: 'Vị trí', reason: 'Lý do', category: 'Nhóm hàng' }[d.groupBy]])
    if ('metric' in d) info.push(['Xếp theo', d.metric === 'revenue' ? 'Doanh thu' : 'Số lượng'], ['Giới hạn', d.limit])
    if ('windowFrom' in d) info.push(['Ngưỡng ngày', d.days])
    if ('knownValueAdjustment' in d) info.push(['Giá trị tồn (đ)', amount(d.summary.value)], ['Phần đã biết (đ)', amount(d.summary.knownValue)], ['Điều chỉnh (đ)', amount(d.knownValueAdjustment)])
    if ('sourceBreakdown' in d) info.push(['Tổn thất (đ)', amount(d.summary.loss)], ['Phần đã biết (đ)', amount(d.summary.knownLoss)], ['Điều chỉnh (đ)', amount(d.knownLossAdjustment)])
  }
  const blob = await writeXlsxFile([...tabs, table('Thông tin', ['Phạm vi', 'Giá trị'], info)]).toBlob()
  const current = useAuthStore.getState().session
  if (signal.aborted || current?.user.role !== 'owner' || current.user.id !== session.user.id || current.loginId !== session.loginId) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  const product = d !== 'catalog' && 'kind' in d ? '-' + d.productId : ''
  link.download = 'FoMart-' + tabs[0]?.sheet + product + '-' + todayInVietnam() + '.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

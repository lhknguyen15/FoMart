import type { StockCountStatus } from '../../../api/inventory'

const labels: Record<StockCountStatus, string> = { counting: 'Đang đếm', submitted: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã hủy' }
// Trạng thái luôn có chữ, không chỉ màu.
export function StockCountStatusBadge({ status }: { status: StockCountStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-sm font-semibold ${status === 'approved' ? 'bg-ok/10 text-ok' : status === 'submitted' ? 'bg-warn/10 text-warn' : 'bg-paper text-ink-muted'}`}>{labels[status]}</span>
}

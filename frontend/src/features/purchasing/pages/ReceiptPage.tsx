import { Comparison } from '../components/OrderReceiving'
import { useAuthStore } from '../../../stores/useAuthStore'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../../api/types'
import { DraftReceipt } from '../components/DraftReceipt'
import { ReceiptSummary } from '../components/ReceiptSummary'
import { useReceipt } from '../hooks/useGoodsReceipts'

// Một phiếu nhập (UC-04, SC-10): nháp thì nhập hàng, đã hoàn tất / đã hủy thì xem.
export function ReceiptPage() {
  const { id } = useParams()
  const scope = useAuthStore(s => String(s.session?.user.id) + s.session?.user.role)
  const receiptId = Number(id)
  const receipt = useReceipt(receiptId)

  if (!Number.isInteger(receiptId) || receiptId <= 0 || (receipt.error instanceof ApiError && receipt.error.status === 404)) {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-semibold">Không tìm thấy phiếu nhập này.</p>
        <Link to="/nhap-hang" className="min-h-11 font-semibold text-brand-700">
          Về danh sách phiếu nhập
        </Link>
      </div>
    )
  }
  if (receipt.isPaused) return <p role="alert">Mất kết nối. Phiếu nhập sẽ tải lại khi có mạng.</p>
  if (receipt.isPending) return <p className="text-ink-muted">Đang tải phiếu nhập…</p>
  if (receipt.isError) return <div role="alert" className="space-y-3">
    <p className="font-semibold text-bad">{receipt.error.message}</p>
    <button className="min-h-12 rounded-lg border border-line px-4" onClick={() => void receipt.refetch()}>Thử lại</button>
  </div>

  return receipt.data.status === 'draft' ? <DraftReceipt key={scope + id} receipt={receipt.data} /> :
    <div className="space-y-4"><Comparison receipt={receipt.data} /><ReceiptSummary key={scope + id} receipt={receipt.data} /></div>
}

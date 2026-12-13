import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { getOrder } from '../../../api/purchasing'
import { formatDateTime } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { action, control, layout, panel, primary, statuses } from '../hooks/usePurchaseOrders'

export function PurchaseOrderPage() {
  const user = useAuthStore(s => s.session?.user)
  const { id } = useParams()
  if (user?.role !== 'owner') return <p role="alert">Chỉ chủ tiệm được xem phiếu đặt.</p>
  if (!id || !/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) return <p role="alert">Mã phiếu không hợp lệ.</p>
  return <Detail owner={user.id} id={Number(id)} />
}

function Detail({ owner, id }: { owner: number; id: number }) {
  const { data, isError, isPaused, refetch } = useQuery({
    queryKey: ['order', owner, id], queryFn: ({ signal }) => getOrder(id, signal),
  })
  return <div className={layout}>
    <Link className={action} to="/dat-hang">Phiếu đặt</Link>
    {isPaused || isError ? <div role="alert">Không tải được phiếu. <button className={action} onClick={() => void refetch()}>Thử lại</button></div>
      : !data ? <p role="status">Đang tải phiếu…</p> : <>
        <div>
          <h1 className="text-2xl font-bold">{data.code}</h1>
          <p className="text-lg">{data.supplierName} · <strong>{statuses[data.status]}</strong></p>
          <p className="text-sm text-ink-muted">{formatDateTime(data.createdAt)} · {data.lineCount} mặt hàng</p>
        </div>
        {!data.hasSnapshot && <p className="text-warn">Phiếu cũ chưa lưu tên tại lúc đặt. Đang hiển thị tên trong danh mục hiện tại.</p>}
        {data.receivingBlockedReason && (data.status === 'ordered' || data.status === 'partial') &&
          <p className="text-warn">Chưa thể nhận hàng. {data.receivingBlockedReason}</p>}
        {data.hasSnapshot && !data.receivingBlockedReason && (data.status === 'ordered' || data.status === 'partial') &&
          <Link className={primary} to={'/nhap-hang?orderId=' + id + '&supplierId=' + data.supplierId}>Nhận hàng</Link>}
        <ol className={panel}>{data.lines.map(l => <li key={l.id} className="p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{l.productName}</strong>
            <span>{l.qty} {l.unitName} {l.baseUnitName && l.factor > 1 && ' · ' + l.baseQty + ' ' + l.baseUnitName}</span>
          </div>
          <p className="text-sm text-ink-muted">Đã nhận {l.receivedQty} {l.unitName}
              {!!l.remainderBaseQty && ' và ' + l.remainderBaseQty + ' ' + l.baseUnitName}
              {l.factor > 1 && l.receivedBaseQty != null && ' · ' + l.receivedBaseQty + ' ' + l.baseUnitName}</p>
        </li>)}</ol>
        {data.note && <p className="whitespace-pre-wrap"><strong>Ghi chú nội bộ</strong><br />{data.note}</p>}
        {data.message && data.status !== 'cancelled' && <Message key={id} text={data.message} initial={data.status !== 'ordered'} />}
      </>}
  </div>
}

function Message({ text, initial }: { text: string; initial: boolean }) {
  const [state, set] = useState<'idle' | 'copying' | 'done' | 'manual'>('idle')
  async function copy() {
    set('copying')
    try {
      await navigator.clipboard.writeText(text)
      set('done')
    } catch { set('manual') }
  }
  return <section className="space-y-3">
    <h2 className="text-lg font-bold">Tin nhắn cho nhà cung cấp</h2>
    {initial && <p className="text-warn">Tin nhắn ghi số lượng đặt ban đầu. Kiểm tra lượng đã nhận trước khi gửi.</p>}
    {state === 'manual' ? <>
      <p role="status">Chọn nội dung bên dưới và sao chép thủ công.</p>
      <textarea aria-label="Tin nhắn" className={control} rows={6} value={text} onFocus={e => e.target.select()} readOnly />
    </> : <p className="whitespace-pre-wrap rounded-xl bg-brand-50 p-4">{text}</p>}
    <button className={primary} onClick={copy} disabled={state === 'copying'}>Sao chép tin nhắn</button>
    <p role="status">{state === 'done' && 'Đã sao chép. Bạn có thể dán vào cuộc trò chuyện với nhà cung cấp.'}</p>
  </section>
}

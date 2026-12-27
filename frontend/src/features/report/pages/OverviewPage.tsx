import { ExportExcel } from '../ExportExcel'
import { ArrowClockwiseIcon, CaretRightIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { formatDate, formatMoney, formatTime } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useOverview } from '../hooks/useReport'

// SC-05: doanh thu ngày thanh toán và các việc đang cần xử lý trên toàn tiệm.
export function OverviewPage() {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  const overview = useOverview()
  const [refreshMessage, setRefreshMessage] = useState('')
  if (!owner) return <p role="alert">Trang Tổng quan chỉ dành cho chủ tiệm.</p>
  const data = overview.data
  const tasks = data ? [
    { label: 'Lô đã hết hạn', count: data.attention.expiredLots, to: '/han-dung?expiry=expired', urgent: true },
    { label: `Lô sắp hết hạn (dưới ${data.attention.expiryWarnDays} ngày)`, count: data.attention.nearExpiryLots, to: '/han-dung?expiry=near_expiry' },
    { label: 'Sản phẩm tồn âm', count: data.attention.negativeStockProducts, to: '/ton-kho?stockFilter=negative', urgent: true },
    { label: 'Sản phẩm cần kiểm kê', count: data.attention.needsCountProducts, to: '/ton-kho?stockFilter=needs_count' },
    { label: 'Sản phẩm sắp hết', count: data.attention.lowStockProducts, to: '/ton-kho?stockFilter=low' },
    { label: 'Phiếu xuất hủy chờ duyệt', count: data.attention.pendingDisposals, to: '/xuat-huy?status=pending' },
    { label: 'Phiếu kiểm kê chờ duyệt', count: data.attention.pendingStockCounts, to: '/kiem-ke?status=submitted' },
    { label: 'Hóa đơn chờ chuyển khoản', count: data.sales.pendingCount, to: '/hoa-don?status=pending_payment&scope=all' },
  ] : []
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 lg:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Tổng quan</h1>{data && <ExportExcel data={data} />}
          {data && <p className="mt-1 text-sm text-ink-muted tabular-nums">Ngày {formatDate(data.date)} · Cập nhật {formatTime(data.updatedAt)} (giờ Việt Nam)</p>}
        </div>
        <span className="flex flex-wrap gap-4"><Link to="/bao-cao/ty-le-ghi-nhan" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tỷ lệ ghi nhận</Link><Link to="/bao-cao/ton-that" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tổn thất</Link><Link to="/bao-cao/gia-tri-ton" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Giá trị tồn</Link><Link to="/bao-cao/doanh-thu" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Báo cáo doanh thu</Link>
          <Link to="/bao-cao/lai-gop" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Lãi gộp</Link>
          <Link to="/cai-dat/cua-hang" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline lg:hidden">Cửa hàng</Link>
          <Link to="/bao-cao/ban-chay" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Bán chạy</Link>
          <Link to="/bao-cao/ton-lau" className="flex min-h-12 items-center font-semibold text-brand-700 underline-offset-4 hover:underline">Tồn lâu</Link></span>
        <button type="button" onClick={() => {
          setRefreshMessage('Đang làm mới tổng quan…')
          void overview.refetch().then(result => setRefreshMessage(result.isError ? 'Không làm mới được tổng quan. Hãy thử lại.' : 'Đã làm mới tổng quan.'))
        }} disabled={overview.isFetching}
          className="flex min-h-12 items-center gap-2 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-brand-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand-500">
          <ArrowClockwiseIcon size="1.25em" aria-hidden="true" />{overview.isFetching ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>
      <p role="status" className="sr-only">{refreshMessage}</p>
      {overview.isPending && <p role="status" className="py-8 text-ink-muted">Đang tải tổng quan hôm nay…</p>}
      {overview.isError && <p role="alert" className="rounded-xl border border-bad bg-surface p-4 text-bad">Không tải được tổng quan. {overview.error.message} Hãy bấm Làm mới để thử lại.{data ? ' Số liệu bên dưới là lần tải thành công gần nhất.' : ''}</p>}
      {data && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section aria-labelledby="overview-sales" className="order-2 rounded-xl border border-line bg-surface p-4 lg:order-1 lg:p-6">
          <h2 id="overview-sales" className="text-lg font-semibold">Doanh thu hôm nay</h2>
          <dl className="mt-4 divide-y divide-line">
            {[
              ['Tổng doanh thu', formatMoney(data.sales.revenue)], ['Hóa đơn đã thanh toán', data.sales.paidCount],
              [`Tiền mặt · ${data.sales.cashCount} hóa đơn`, formatMoney(data.sales.cashRevenue)],
              [`Chuyển khoản · ${data.sales.transferCount} hóa đơn`, formatMoney(data.sales.transferRevenue)],
              ['Hóa đơn thanh toán hôm nay đã hủy', data.sales.cancelledCount],
            ].map(([label, value]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <dt className="text-ink-muted">{label}</dt><dd className={`font-semibold tabular-nums ${label === 'Tổng doanh thu' ? 'text-2xl' : ''}`}>{value}</dd>
            </div>)}
          </dl>
          {data.sales.paidCount === 0 && <p className="mt-3 text-sm text-ink-muted">Hôm nay chưa có hóa đơn đã thanh toán còn hiệu lực.</p>}
          <p className="mt-4 text-sm text-ink-muted">Tính theo thời điểm nhận tiền từ 00:00 đến 24:00 giờ Việt Nam. Loại hóa đơn chờ và đã hủy; hủy sau đó sẽ điều chỉnh doanh thu ngày nhận tiền.</p>
        </section>
        <section aria-labelledby="overview-tasks" className="order-1 rounded-xl border border-line bg-surface p-4 lg:order-2 lg:p-6">
          <h2 id="overview-tasks" className="text-lg font-semibold">Việc cần xử lý</h2>
          <p className="mt-1 text-sm text-ink-muted">Trạng thái hiện tại trên toàn tiệm. Lô được đếm riêng tại mỗi vị trí.</p>
          {tasks.every(task => task.count === 0) && <p className="mt-4 text-sm text-ok">Hiện không có việc nào trong danh sách cần xử lý.</p>}
          <ul className="mt-4 divide-y divide-line">
            {tasks.filter(task => task.count > 0).map(task => <li key={task.to}>
              <Link to={task.to} className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-3 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500">
                <span className="min-w-0 flex-1">{task.label}</span>
                <span className={`font-semibold tabular-nums ${task.count > 0 && task.urgent ? 'text-bad' : ''}`}>{task.count}</span>
                <CaretRightIcon size="1.125rem" aria-hidden="true" className="shrink-0 text-ink-muted" />
              </Link>
            </li>)}
          </ul>
        </section>
      </div>}
    </div>
  )
}

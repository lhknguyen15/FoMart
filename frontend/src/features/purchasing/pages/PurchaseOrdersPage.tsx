import { Link, useSearchParams } from 'react-router'
import { formatDateTime } from '../../../lib/format'
import { useAuthStore } from '../../../stores/useAuthStore'
import { action, control, layout, panel, primary, statuses, useOrders, useSuppliers } from '../hooks/usePurchaseOrders'

export function PurchaseOrdersPage() {
  const user = useAuthStore(s => s.session?.user)
  return user?.role === 'owner' ? <Orders owner={user.id} /> : <p role="alert">Chỉ chủ tiệm được xem phiếu đặt.</p>
}

function Orders({ owner }: { owner: number }) {
  const [params, set] = useSearchParams()
  const supplier = params.get('supplierId') ?? ''
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const valid = Number.isInteger(page) && page > 0 && page <= 2147483647 &&
    (!status || Object.hasOwn(statuses, status)) && (!supplier || /^[1-9]\d*$/.test(supplier))
  const providers = useSuppliers(owner)
  const { data, isError, isPaused, refetch } = useOrders(owner, page, supplier, status, valid)
  function change(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    set(next)
  }
  const pages = data ? Math.ceil(data.totalCount / data.pageSize) : 0
  return <div className={layout}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-bold">Phiếu đặt hàng</h1>
      <Link to="/dat-hang/tao" className={primary}>Lập thủ công</Link>
    </div>
    <Link className={action} to="/dat-hang/goi-y">Gợi ý đặt hàng</Link>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0">Nhà cung cấp
        <select className={control} value={supplier} onChange={e => change('supplierId', e.target.value)}>
          <option value="">Tất cả nhà cung cấp</option>
          {supplier && !providers.data?.some(s => String(s.id) === supplier) && <option value={supplier}>Nhà cung cấp #{supplier}</option>}
          {providers.data?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="min-w-0">Trạng thái
        <select className={control} value={status} onChange={e => change('status', e.target.value)}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
    </div>
    {providers.isError && <button className={action} onClick={() => void providers.refetch()}>Tải lại nhà cung cấp</button>}
    {!valid ? <div role="alert">Bộ lọc không hợp lệ. <button className={action} onClick={() => set({})}>Xóa bộ lọc</button></div>
      : isError || isPaused ? <div role="alert">Không tải được phiếu. <button className={action} onClick={() => void refetch()}>Thử lại</button></div>
      : !data ? <p role="status">Đang tải phiếu…</p>
      : !data.items.length ? <div className="space-y-2">
        <p>{page > 1 ? 'Trang này không có phiếu.' : 'Chưa có phiếu phù hợp.'}</p>
        {page > 1 && <button className={action} onClick={() => change('page', '')}>Về trang 1</button>}
      </div> : <>
        <ul className={panel}>{data.items.map(o => <li key={o.id}>
          <Link to={'/dat-hang/' + o.id} className="flex flex-wrap justify-between gap-2 p-4 hover:bg-brand-50">
            <div><strong className="text-brand-700">{o.code}</strong> · {o.supplierName}
              <p className="text-sm text-ink-muted">{formatDateTime(o.createdAt)} · {o.lineCount} mặt hàng</p></div>
            <span className="font-semibold">{statuses[o.status]}</span>
          </Link>
        </li>)}</ul>
        {pages > 1 && <nav className="flex flex-wrap items-center justify-end gap-3" aria-label="Trang phiếu đặt">
          <button className={action} disabled={page === 1} onClick={() => change('page', String(page - 1))}>Trước</button>
          {page}/{pages}
          <button className={action} disabled={page === pages} onClick={() => change('page', String(page + 1))}>Sau</button>
        </nav>}
      </>}
  </div>
}

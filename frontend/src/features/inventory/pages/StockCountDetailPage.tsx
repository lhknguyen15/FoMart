import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { ProductResponse } from '../../../api/catalog'
import type { StockCountLineResponse } from '../../../api/inventory'
import { ScanPanel } from '../../../components/ui/ScanPanel'
import { formatDateTime } from '../../../lib/format'
import { scanFeedback } from '../../../lib/feedback'
import { useAuthStore } from '../../../stores/useAuthStore'
import { ProductPicker } from '../../catalog/components/ProductPicker'
import { useLocations } from '../../catalog/hooks/useLocations'
import { useBarcodeLookup, useProductLoader } from '../../catalog/hooks/useProducts'
import { StockCountApproval } from '../components/StockCountApproval'
import { StockCountLineEditor } from '../components/StockCountLineEditor'
import { StockCountStatusBadge } from '../components/StockCountStatusBadge'
import { useCancelStockCount, useSaveStockCountLine, useStockCount, useSubmitStockCount } from '../hooks/useStockCounts'

// SC-13: số hệ thống ẩn trong màn đếm, chủ tiệm xử lý lệch sau khi gửi.
export function StockCountDetailPage() {
  const id = Number(useParams().id)
  const detail = useStockCount(id)
  const save = useSaveStockCountLine(id)
  const submit = useSubmitStockCount(id)
  const cancel = useCancelStockCount(id)
  const user = useAuthStore(s => s.session?.user)
  const locations = useLocations()
  const lookup = useBarcodeLookup()
  const loadProduct = useProductLoader()
  const [editing, setEditing] = useState<StockCountLineResponse | null>(null)
  const [adding, setAdding] = useState<ProductResponse | null>(null)
  const [scannedUnitId, setScannedUnitId] = useState<number>()
  const [locationId, setLocationId] = useState(0)
  const [skip, setSkip] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const lookupBusy = useRef(false)
  const selectionLocked = useRef(false)
  const count = detail.data
  const isOwner = user?.role === 'owner'
  const canEdit = count?.status === 'counting' && (isOwner || count.createdBy === user?.id)

  const pick = (product: ProductResponse, unitId?: number) => {
    if (selectionLocked.current) return
    selectionLocked.current = true
    save.reset()
    setSaved(null)
    setAdding(product)
    setScannedUnitId(unitId)
    setEditing(null)
    setLocationId(count?.locationId ?? 0)
  }
  const onCode = async (code: string) => {
    if (lookupBusy.current || selectionLocked.current) return
    lookupBusy.current = true
    setScanning(true)
    setNotice(null)
    try { const match = await lookup(code); pick(await loadProduct(match.productId), match.unitId); scanFeedback('ok') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Không tìm được hàng. Hãy thử tìm theo tên.') }
    finally { lookupBusy.current = false; setScanning(false) }
  }
  if (detail.isPending) return <p role="status">Đang tải phiếu kiểm kê…</p>
  if (detail.isError || !count) return <p role="alert" className="text-bad">{detail.error?.message ?? 'Không tìm thấy phiếu.'}</p>
  const counted = count.lines.filter(l => l.countedQty !== null).length
  const visible = count.lines.filter(l => `${l.productName} ${l.locationName}`.toLocaleLowerCase('vi').includes(keyword.toLocaleLowerCase('vi')))
  const chosenLocation = locations.data?.find(l => l.id === locationId)
  const existingPair = adding ? count.lines.find(l => l.productId === adding.id && l.locationId === locationId) : undefined
  const editor = editing ?? existingPair ?? (adding && chosenLocation ? {
    productId: adding.id, productName: adding.name, locationId, locationName: chosenLocation.name,
    baseUnitName: adding.units.find(u => u.isBase)?.name ?? '', units: adding.units.filter(u => u.isActive), countedQty: null, note: null,
  } : null)
  const closeEditor = () => { setEditing(null); setAdding(null); selectionLocked.current = false }
  return <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:max-w-none">
    <Link to="/kiem-ke" className="flex min-h-11 items-center font-semibold text-brand-700">Về danh sách kiểm kê</Link>
    <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold tabular-nums">{count.code}</h1><StockCountStatusBadge status={count.status} /></div>
    <p className="text-sm text-ink-muted">{count.createdByName} · Lập {formatDateTime(count.createdAt)}{count.submittedAt && ` · Gửi ${formatDateTime(count.submittedAt)}`}{count.approvedAt && ` · Duyệt ${formatDateTime(count.approvedAt)} bởi ${count.approvedByName ?? ''}`}</p>
    {count.note && <p>{count.note}</p>}
    {canEdit && <div className="max-w-3xl rounded-xl border border-brand-600 bg-brand-50 p-4"><p className="font-semibold">Đếm hàng thực tế, không đối chiếu số hệ thống</p><p className="text-sm text-ink-muted">Đã đếm {counted}/{count.lines.length} dòng. Nhập 0 nếu không còn hàng; để trống nếu chưa đếm.</p></div>}
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.85fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        {canEdit && <>
          {!editing && !adding && <><ScanPanel onCode={code => { void onCode(code) }} />
          {!scanning && <ProductPicker inputId="count-product-search" onBarcode={code => { void onCode(code) }} onPick={product => pick(product)} describeItem={item => item.baseUnitName} describeUnit={u => `${u.factor} đơn vị cơ sở`} autoUnit={units => units.find(u => u.isBase)} />}</>}
          {scanning && <p role="status">Đang tìm hàng theo mã…</p>}
          {notice && <p role="alert" className="text-bad">{notice}</p>}
          {adding && !count.locationId && <label className="flex flex-col gap-1 font-semibold">Vị trí đếm {adding.name}<select disabled={!!editor || locations.isPending} value={locationId} onChange={e => setLocationId(Number(e.target.value))} className="h-12 rounded-lg border border-line bg-surface px-3 text-base disabled:opacity-60"><option value="0">Chọn vị trí</option>{locations.data?.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
          {adding && locations.isPending && <p role="status">Đang tải vị trí…</p>}
          {adding && locations.isError && <p role="alert" className="text-bad">Không tải được vị trí. <button type="button" onClick={() => void locations.refetch()} className="min-h-11 px-3 font-semibold underline">Thử lại</button></p>}
          {adding && !editor && <button type="button" onClick={closeEditor} className="min-h-11 self-start px-3 font-semibold text-brand-700">Bỏ chọn hàng</button>}
          {editor && <StockCountLineEditor key={`${editor.productId}-${editor.locationId}`} {...editor} scannedUnitId={adding ? scannedUnitId : undefined} busy={save.isPending} error={save.error?.message} onCancel={closeEditor}
            onSave={line => save.mutate(line, { onSuccess: () => { setSaved(`Đã lưu số đếm ${editor.productName} tại ${editor.locationName}.`); closeEditor() } })} />}
        </>}
        {saved && <p role="status" className="font-semibold text-ok">{saved}</p>}
        <label className="flex flex-col gap-1 text-sm font-semibold">Tìm trong phiếu<input type="search" value={keyword} onChange={e => { setKeyword(e.target.value); setPage(0) }} placeholder="Tên hàng hoặc vị trí" className="h-12 rounded-lg border border-line bg-surface px-3 text-base" /></label>
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">{visible.slice(page * 40, (page + 1) * 40).map(l => <li key={l.id} className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{l.productName}</p><p className="text-sm text-ink-muted">{l.locationName}</p></div>
            <span className="font-semibold tabular-nums">{l.countedQty === null ? 'Chưa đếm' : `${l.countedQty.toLocaleString('vi-VN')} ${l.baseUnitName}`}</span></div>
          {l.note && <p className="text-sm text-ink-muted">{l.note}</p>}
          {l.systemQty !== null && <p className="text-sm tabular-nums">Hệ thống lúc tạo: {l.systemQty} · Biến động: {l.movesDuring ?? '—'} · <strong className={l.diff ? 'text-warn' : 'text-ok'}>{l.diff === null ? 'Bỏ qua' : `Lệch ${l.diff > 0 ? '+' : ''}${l.diff}`}</strong></p>}
          {l.reason && <p className="text-sm text-ink-muted">{({ unrecorded_sale: 'Bán không ghi nhận', loss: 'Thất thoát', unknown: 'Không rõ', unrecorded_receipt: 'Nhập hàng chưa ghi', undelivered_sale: 'Bán đã ghi nhưng không giao', other: 'Khác' })[l.reason]}</p>}
          {canEdit && <div className="flex flex-wrap gap-3"><button type="button" disabled={save.isPending || !!editor || !!adding || scanning} onClick={() => { selectionLocked.current = true; save.reset(); setSaved(null); setEditing(l); setAdding(null) }} className="min-h-11 rounded-lg border border-line px-4 font-semibold text-brand-700 disabled:opacity-60">{l.countedQty === null ? 'Nhập số đếm' : 'Sửa số đếm'}</button>
            {l.countedQty !== null && <button type="button" disabled={save.isPending || !!editor || !!adding || scanning} onClick={() => save.mutate({ productId: l.productId, locationId: l.locationId, countedQty: null, note: l.note })} className="min-h-11 px-3 text-sm font-semibold text-ink-muted disabled:opacity-60">Đánh dấu chưa đếm</button>}</div>}
        </li>)}</ul>
        {visible.length > 40 && <nav aria-label="Trang số đếm" className="flex flex-wrap items-center justify-between gap-3"><button type="button" disabled={page === 0} onClick={() => setPage(p => p - 1)} className="min-h-11 rounded-lg border border-line px-3 font-semibold disabled:opacity-60">Trang trước</button><span aria-live="polite">Trang {page + 1}/{Math.ceil(visible.length / 40)}</span><button type="button" disabled={(page + 1) * 40 >= visible.length} onClick={() => setPage(p => p + 1)} className="min-h-11 rounded-lg border border-line px-3 font-semibold disabled:opacity-60">Trang sau</button></nav>}
        {!visible.length && <p className="text-ink-muted">Không có dòng nào khớp bộ lọc.</p>}
      </div>
      <div className="flex flex-col gap-4 lg:sticky lg:top-6">
        {canEdit && <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-lg font-semibold">Gửi số đếm</h2><p>Đã đếm {counted}/{count.lines.length} dòng. Sau khi gửi, bạn không thể sửa số đếm.</p>
          {counted < count.lines.length && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={skip} onChange={e => setSkip(e.target.checked)} className="size-5 accent-brand-600" />Bỏ qua {count.lines.length - counted} dòng chưa đếm, giữ nguyên tồn các dòng đó</label>}
          {submit.isError && <p role="alert" className="font-semibold text-bad">{submit.error.message}</p>}
          {save.isError && !editor && <p role="alert" className="text-bad">{save.error.message}</p>}
          <button type="button" disabled={submit.isPending || save.isPending || !!editor || !!adding || scanning || counted === 0} onClick={() => submit.mutate(skip)} className="min-h-14 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{submit.isPending ? 'Đang gửi…' : 'Gửi phiếu kiểm kê'}</button>
        </div>}
        {count.status === 'submitted' && (isOwner ? <StockCountApproval count={count} /> : <p className="rounded-xl border border-line bg-surface p-4">Đã gửi số đếm. Phiếu đang chờ chủ tiệm duyệt; tồn chưa thay đổi.</p>)}
        {count.status === 'approved' && <p role="status" className="rounded-xl border border-ok bg-ok/10 p-4 font-semibold text-ok">Đã duyệt phiếu. Tồn kho đã được điều chỉnh theo chênh lệch.</p>}
        {(canEdit || (isOwner && count.status === 'submitted')) && <div className="flex flex-col gap-3">
          {!confirmCancel ? <button type="button" disabled={save.isPending || !!editor || !!adding || scanning} onClick={() => setConfirmCancel(true)} className="min-h-11 self-start px-3 font-semibold text-bad disabled:opacity-60">Hủy phiếu này</button> : <>
            <p>Hủy phiếu kiểm kê? Số đếm sẽ không được dùng để điều chỉnh tồn.</p><div className="flex gap-3"><button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: () => setConfirmCancel(false) })} className="min-h-12 rounded-lg border border-bad px-4 font-semibold text-bad disabled:opacity-60">{cancel.isPending ? 'Đang hủy…' : 'Xác nhận hủy phiếu'}</button><button type="button" onClick={() => setConfirmCancel(false)} className="min-h-12 px-4 font-semibold">Giữ phiếu</button></div></>}
          {cancel.isError && <p role="alert" className="text-bad">{cancel.error.message}</p>}
        </div>}
      </div>
    </div>
  </div>
}

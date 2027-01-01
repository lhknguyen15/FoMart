import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRightIcon, ArrowsLeftRightIcon, ClockCounterClockwiseIcon, TrashIcon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { v4 } from 'uuid'
import { getProduct, type LocationResponse } from '../../../api/catalog'
import type { Transfer, TransferRequest } from '../../../api/transfers'
import { ScanPanel } from '../../../components/ui/ScanPanel'
import { useAuthStore } from '../../../stores/useAuthStore'
import { useLocations } from '../../catalog/hooks/useLocations'
import { useBarcodeLookup, useProduct, useProductSearch } from '../../catalog/hooks/useProducts'
import { useSuggestions, useTransferHistory, useTransferSubmit } from '../hooks/useTransfers'

const field = 'w-full min-w-0 min-h-12 rounded-xl border border-line bg-paper px-3'
const panel = 'grid min-w-0 gap-3 rounded-2xl border border-line bg-surface p-4'
const primary = 'min-h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-50'
const secondary = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 font-semibold text-brand-700 hover:bg-paper disabled:opacity-50'
const muted = 'text-sm text-ink-muted'
const error = 'rounded-xl bg-cream p-3 font-semibold text-bad'

type Row = { productId: number, name: string, unitId: number, unit: string, factor: number, qty: string, base: string }
type Place = LocationResponse
type Pair = [number, number]

function Modal({ title, close, children }: { title: string, close: () => void, children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    dialog.querySelector('button')?.focus()
    return () => dialog.close?.()
  }, [])
  return <dialog ref={ref} aria-labelledby="transfer-title" onCancel={e => { e.preventDefault(); close() }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[min(28rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/50">
    <div className="grid min-w-0 gap-4 wrap-anywhere">
      <h2 id="transfer-title" className="text-xl font-bold">{title}</h2>
      {children}
    </div>
  </dialog>
}

function Pager({ page, pages, change }: { page: number, pages: number, change: (n: number) => void }) {
  if (pages <= 1 && page === 1) return null
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <button className={secondary} disabled={page === 1} onClick={() => change(page - 1)}>Trước</button>
    <span>Trang {page}/{pages}</span>
    <button className={secondary} disabled={page >= pages} onClick={() => change(page + 1)}>Sau</button>
  </div>
}

function Receipt({ doc }: { doc: Transfer }) {
  return <details className="min-w-0 rounded-xl border border-line bg-surface p-3 wrap-anywhere">
    <summary className="min-h-12 cursor-pointer font-semibold">
      <span>{doc.code}</span> · {doc.isAuto ? 'Tự bù khi bán' : 'Thủ công'}
      <span className="block">{doc.fromLocation} → {doc.toLocation}</span>
    </summary>
    <p className={muted}>{doc.createdBy} · {new Date(doc.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>
    {doc.saleId && <Link className="text-brand-700 underline" to={'/hoa-don/' + doc.saleId}>{doc.saleCode}</Link>}
    {doc.note && <p>{doc.note}</p>}
    {doc.lines.map(line => <div className="mt-3 border-t border-line pt-2" key={line.productId}>
      <strong>{line.productName} · {line.baseQty} {line.unitName}</strong>
      {line.lots.map(lot => <p key={lot.lotId} className={muted}>
        Lô #{lot.lotId} {lot.expiryDate && '· Hạn ' + lot.expiryDate.split('-').reverse().join('/')} · {lot.qty} {line.unitName}
      </p>)}
    </div>)}
  </details>
}

function History({ places }: { places: Place[] }) {
  const [location, setLocation] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const history = useTransferHistory(location, type, page)
  return <section className={panel}>
    <h2 className="text-lg font-bold">Lịch sử chuyển kho</h2>
    <div className="grid gap-2 sm:grid-cols-2">
      <select className={field} aria-label="Lọc vị trí" value={location} onChange={e => { setPage(1); setLocation(e.target.value) }}>
        <option value="">Tất cả vị trí</option>
        {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <select className={field} aria-label="Loại phiếu" value={type} onChange={e => { setPage(1); setType(e.target.value) }}>
        <option value="">Tất cả loại phiếu</option><option value="false">Thủ công</option><option value="true">Tự bù khi bán</option>
      </select>
    </div>
    {history.isPending ? <p role="status">Đang tải lịch sử…</p> : history.isError ?
      <button className={secondary} onClick={() => void history.refetch()}>Thử tải lại lịch sử</button> :
      history.data.items.length ? history.data.items.map(d => <Receipt key={d.id} doc={d} />) : <p>Chưa có phiếu chuyển.</p>}
    <Pager page={page} pages={history.data?.totalPages ?? 0} change={setPage} />
  </section>
}

function UnitChoice({ row, pick }: { row: Row, pick: (row: Row) => void }) {
  const product = useProduct(row.productId)
  const units = product.data?.units?.filter(u => u.isActive) ?? []
  if (units.length < 2) return null
  return <select aria-label={'Đơn vị '+row.name+' ('+row.unit+')'} className={field + ' max-w-36'}
    value={row.unitId} onChange={e => {
      const unit = units.find(u => u.id === Number(e.target.value))
      if (unit) pick({ ...row, unitId: unit.id, unit: unit.name, factor: unit.factor })
    }}>
    {units.map(u => <option key={u.id} value={u.id}>{u.name}{!u.isBase && ' × '+u.factor}</option>)}
  </select>
}

function Editor({ places, userId }: { places: Place[], userId: number }) {
  // Editor chỉ được dựng khi có ít nhất hai vị trí hoạt động.
  const destination = places.find(p => p.isDefaultSale) ?? places[0]!
  const source = places.filter(p => p.id !== destination.id).sort((a,b) =>
    Number(b.type === 'storage') - Number(a.type === 'storage') || a.name.localeCompare(b.name, 'vi') || a.id-b.id)[0]!
  const [pair, setPair] = useState<Pair>([source.id, destination.id])
  const [from, to] = pair
  const [changing, setChanging] = useState<Pair | null>(null)
  const [keyword, setKeyword] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')
  const [lookups, setLookups] = useState(0)
  const [review, setReview] = useState<TransferRequest | null>(null)
  const [page, setPage] = useState(1)
  const submit = useTransferSubmit(userId)
  const search = useProductSearch(keyword)
  const lookup = useBarcodeLookup()
  const query = useSuggestions(from, to, page)
  const epoch = useRef(0)
  const label = (id: number) => places.find(p => p.id === id)?.name ?? 'Vị trí đã ngừng dùng'
  const direction = label(from) + ' → ' + label(to)
  const blocked = submit.busy || !!submit.pending
  const totals = new Map<number, { name: string, base: string, qty: number }>()
  for (const row of rows) {
    const qty = (totals.get(row.productId)?.qty ?? 0) + Number(row.qty) * row.factor
    totals.set(row.productId, { name: row.name, base: row.base, qty })
  }
  const valid = rows.length > 0 && rows.every(r => /^[0-9]+$/.test(r.qty) && Number(r.qty) > 0)
    && [...totals.values()].every(r => r.qty <= 2147483647) && places.some(p => p.id === from) && places.some(p => p.id === to)

  function reset() {
    epoch.current++
    setRows([])
    setKeyword('')
    setProblem('')
    setNote('')
    setChanging(null)
    setPage(1)
  }
  function change(next: Pair) {
    reset()
    setPair(next)
    submit.clearFeedback()
  }
  function pickPlace(index: number, id: number) {
    const next: Pair = id === pair[1-index] ? [to, from] : index === 0 ? [id, to] : [from, id]
    if (rows.length || note) setChanging(next)
    else change(next)
  }
  function add(row: Row) {
    submit.clearFeedback()
    setProblem('')
    setKeyword('')
    setRows(old => old.some(r => r.unitId === row.unitId) ? old.map(r => r.unitId === row.unitId
      ? { ...r, qty: String(Number(r.qty) + Number(row.qty)) } : r) : [...old, row])
  }
  async function select(id?: number, code?: string) {
    const at = epoch.current
    setLookups(count => count + 1)
    try {
      const found = code ? await lookup(code) : null
      const product = await getProduct(found?.productId ?? id!)
      const unit = product.units.find(u => u.isActive && (found ? u.id === found.unitId : u.isBase))
      if (!unit || product.status === 'inactive') throw new Error('Sản phẩm hoặc đơn vị đã ngừng dùng.')
      if (at !== epoch.current) return
      add({ productId: product.id, name: product.name, unitId: unit.id, unit: unit.name,
        factor: unit.factor, base: product.units.find(u => u.isBase)!.name, qty: '1' })
    } catch (e) {
      if (at === epoch.current) setProblem(e instanceof Error ? e.message : 'Không tìm thấy sản phẩm.')
    } finally {
      setLookups(count => count - 1)
    }
  }

  function prepare() {
    epoch.current++
    setReview({ requestId: v4(), fromLocationId: from, toLocationId: to, note: note.trim() || null,
      lines: rows.map(r => ({ unitId: r.unitId, qty: Number(r.qty) })) })
  }
  const summary = [...totals.entries()].map(([id,r]) => {
    const suggested = query.data?.items.find(s => s.productId === id)
    return <div key={id} className="grid gap-1">
      <div className="flex flex-wrap justify-between gap-2">
        <span className="wrap-anywhere">{r.name}</span><strong className="tabular-nums">{r.qty} {r.base}</strong>
      </div>
      {suggested && <p className={muted}>{suggested.availableQty >= r.qty
        ? 'Dự kiến kho còn ' + (suggested.availableQty - r.qty) + ' · Kệ có ' + (suggested.shelfQty + r.qty) + ' ' + r.base
        : 'Kho chỉ có ' + suggested.availableQty + ' ' + r.base}</p>}
    </div>
  })

  return <div className="grid min-w-0 gap-4">
    {submit.saved && <div className="grid gap-2"><p role="status" className="font-semibold text-brand-700">Đã chuyển kho.</p><Receipt doc={submit.saved} /></div>}
    {submit.error && <p className={error} role="alert">{submit.error}</p>}
    {submit.pending && <div className={panel}>
      <strong>Phiếu chưa rõ kết quả</strong>
      <p>{label(submit.pending.fromLocationId)} → {label(submit.pending.toLocationId)} · {submit.pending.lines.length} dòng</p>
      <button className={primary} disabled={submit.busy} onClick={() => void submit.submit(submit.pending!, reset)}>Gửi lại cùng phiếu</button>
    </div>}
    <fieldset disabled={blocked} className="grid min-w-0 gap-4">
      <div className="grid grid-cols-1 items-end gap-2 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[1fr_auto_1fr]">
        {['Từ','Đến'].map((text,i) => <label key={text} className={'grid min-w-0 gap-1 font-semibold ' + (i ? 'sm:col-start-3' : '')}>
          {text}
          <select disabled={lookups > 0} className={field} value={pair[i]} onChange={e => pickPlace(i, Number(e.target.value))}>
            {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>)}
        <button disabled={lookups > 0} className={secondary + ' sm:col-start-2 sm:row-start-1'} onClick={() => pickPlace(0,to)} aria-label="Đảo chiều chuyển">
          <ArrowsLeftRightIcon size={22} aria-hidden="true" /><span className="sm:hidden">Đảo chiều</span>
        </button>
      </div>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <section className={panel}>
          <h2 className="text-lg font-bold">Thêm hàng</h2>
          {!blocked && !review && !changing && <ScanPanel onCode={code => void select(undefined, code)} />}
          <input type="search" className={field} aria-label="Tìm sản phẩm" placeholder="Tìm sản phẩm" value={keyword}
            onKeyDown={e => { if (e.key === 'Enter' && /^[0-9]{4,}$/.test(keyword.trim())) void select(undefined, keyword.trim()) }}
            onChange={e => setKeyword(e.target.value)} />
          {problem && <p role="alert" className={error}>{problem}</p>}
          {keyword.trim().length >= 2 && (search.isFetching ? <p role="status">Đang tìm…</p> : search.isError ? <p role="alert">Không tải được sản phẩm.</p>
            : search.data?.items.length ? search.data.items.map(p => <button className={secondary} key={p.id} onClick={() => void select(p.id)}>{p.name}</button>) : <p>Không có sản phẩm phù hợp.</p>)}
          <h2 className="mt-1 border-t border-line pt-3 text-lg font-bold">Gợi ý cần chuyển</h2>
          {query.isPending ? <p role="status">Đang kiểm tra tồn…</p> : query.isError ?
            <button className={secondary} onClick={() => void query.refetch()}>Thử tải lại gợi ý</button> :
            !query.data.items.length ? <p className={muted}>Không có gợi ý cho hai vị trí này. Bạn vẫn có thể quét mã hoặc tìm sản phẩm.</p> :
            query.data.items.map(s => <article key={s.productId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper p-3">
              <div className="min-w-0 wrap-anywhere"><strong>{s.productName}</strong>
                <p className={muted}>Kệ {s.shelfQty}/{s.minShelfStock} · Kho {s.availableQty} {s.unitName}</p></div>
              <button className={secondary} disabled={rows.some(r => r.productId === s.productId)}
                onClick={() => add({ productId:s.productId, name:s.productName, unitId:s.unitId, unit:s.unitName, base:s.unitName, factor:1, qty:String(s.suggestedQty) })}>
                Thêm {s.suggestedQty} {s.unitName}
              </button>
            </article>)}
          <Pager page={page} pages={query.data?.totalPages ?? 0} change={setPage} />
        </section>
        <section className={panel}>
          <h2 className="flex flex-wrap items-center justify-between gap-2 text-lg font-bold">Đang chuyển <span className={muted}>{totals.size} sản phẩm</span></h2>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-brand-700 wrap-anywhere">{label(from)} <ArrowRightIcon aria-label="đến" /> {label(to)}</p>
          {!rows.length && <p className={muted}>Chưa có hàng trong phiếu.</p>}
          {rows.map(r => <div key={r.unitId} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
            <label className="grid min-w-0 flex-1 gap-1 font-semibold wrap-anywhere">{r.name} · {r.unit}
              <input inputMode="numeric" value={r.qty} className={field} aria-label={'Số lượng '+r.name+' ('+r.unit+')'}
                onChange={e => { submit.clearFeedback(); setRows(rows.map(v => v === r ? {...r,qty:e.target.value} : v)) }} />
            </label>
            <UnitChoice row={r} pick={next => {
              if (rows.some(other => other !== r && other.unitId === next.unitId)) {
                setProblem('Đơn vị này đã có trong phiếu. Sửa số lượng trên dòng đó.')
                return
              }
              submit.clearFeedback()
              setProblem('')
              setRows(rows.map(v => v === r ? next : v))
            }} />
            <button className={secondary} aria-label={'Xóa '+r.name+' ('+r.unit+')'} onClick={() => { submit.clearFeedback(); setRows(rows.filter(v => v !== r)) }}><TrashIcon size={21} /></button>
          </div>)}
          {rows.length > 0 && !valid && <p role="alert" className={error}>Kiểm tra vị trí và nhập số nguyên dương trong giới hạn tồn kho.</p>}
          <label className="grid gap-1">Ghi chú<input className={field} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
          {valid && summary}
          {lookups > 0 && <p role="status">Đang tra cứu {lookups} lượt chọn hàng…</p>}
          <button className={primary} disabled={!valid || lookups > 0} onClick={prepare}>{submit.busy ? 'Đang chuyển…' : 'Kiểm tra phiếu'}</button>
        </section>
      </div>
    </fieldset>
    {review && <Modal title="Kiểm tra phiếu" close={() => setReview(null)}>
      <strong>{direction}</strong>{summary}
      {review.note && <p>{review.note}</p>}
      <p className={muted}>Hệ thống sẽ chọn lô và chuyển ngay. Phiếu đã xác nhận không thể sửa.</p>
      <button className={secondary} onClick={() => setReview(null)}>Quay lại</button>
      <button className={primary} onClick={() => { setReview(null); void submit.submit(review, reset) }}>Xác nhận chuyển</button>
    </Modal>}
    {changing && <Modal title="Đổi vị trí chuyển?" close={() => setChanging(null)}>
      <p>Đổi vị trí sẽ bỏ các dòng hàng và ghi chú đang nhập.</p>
      <button className={secondary} onClick={() => setChanging(null)}>Quay lại</button>
      <button className={primary} onClick={() => change(changing)}>Đổi vị trí</button>
    </Modal>}
  </div>
}

export function StockTransferPage() {
  const user = useAuthStore(state => state.session?.user.id)
  const locations = useLocations()
  const places = locations.data?.filter(p => p.isActive) ?? []
  const [history, setHistory] = useState(false)
  return <section className="mx-auto grid min-w-0 max-w-5xl gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">Chuyển kho</h1>
      <button className={secondary} aria-expanded={history} onClick={() => setHistory(!history)}><ClockCounterClockwiseIcon size={20} />Lịch sử</button>
    </div>
    {history && <History places={places} />}
    {locations.isPending ? <p role="status">Đang tải vị trí…</p> : locations.isError ?
      <button className={secondary} onClick={() => void locations.refetch()}>Thử tải lại vị trí</button> :
      places.length < 2 ? <p role="alert">Cần ít nhất hai vị trí đang dùng để chuyển kho.</p> :
      user && <Editor places={places} userId={user} key={user} />}
  </section>
}

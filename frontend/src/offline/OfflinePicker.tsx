import { useState } from 'react'
import { formatMoney } from '../lib/format'
import type { OfflineUnit } from './db'

const fold = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')

export function OfflinePicker({ items, pick, scan }: {
  items: OfflineUnit[]
  pick: (unit: OfflineUnit) => void
  scan: (code: string) => void
}) {
  const [keyword, setKeyword] = useState('')
  const term = fold(keyword)
  const results = term.length < 2 ? [] : items.filter(u => u.barcode === term || fold(u.productName).includes(term)).slice(0, 20)
  return <form role="search" className="grid gap-2" onSubmit={e => {
    e.preventDefault()
    if (/^[0-9]{6,14}$/.test(term)) { scan(term); setKeyword('') }
  }}>
    <input type="search" id="sale-search" aria-label="Tìm hàng theo tên hoặc mã" value={keyword}
      placeholder="Tìm theo tên hoặc gõ mã" onChange={e => setKeyword(e.target.value)}
      className="min-h-12 w-full rounded-lg border border-line bg-surface px-3" />
    {results.map(u => <button key={u.unitId} type="button" onClick={() => { pick(u); setKeyword('') }}
      className="min-h-12 rounded-lg border border-line bg-surface p-2 text-left">
      {u.productName} · {u.unitName} · {formatMoney(u.salePrice)}
    </button>)}
    {term.length >= 2 && !results.length && <p>Không tìm thấy trong danh mục trên máy.</p>}
  </form>
}

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '../../../api/client'
import type { ProductStatus } from '../../../api/catalog'
import { formatMoney } from '../../../lib/format'
import { productKeys, useProductSearch } from '../hooks/useProducts'

interface ButtonItem { id: number; name: string; status: ProductStatus }
const path = '/api/products/quick-buttons'
const key = ['quick-buttons']
const action = 'min-h-12 rounded-lg border border-line px-3 font-semibold hover:bg-brand-50 disabled:opacity-50'

export function QuickButtonSettings() {
  const [open, setOpen] = useState<boolean>()
  return <section className="grid min-w-0 gap-3 rounded-2xl border border-line bg-surface p-4">
    <button type="button" aria-expanded={!!open} onClick={() => setOpen(!open)}
      className="flex min-h-12 items-center justify-between gap-2 text-left text-lg font-bold">
      Nút bán nhanh <span className="text-sm text-brand-700">{open ? 'Thu gọn' : 'Sắp xếp'}</span>
    </button>
    <div hidden={!open}>{open !== undefined && <ButtonEditor />}</div>
  </section>
}

function ButtonEditor() {
  const client = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [draft, setDraft] = useState<{ expected: number[]; items: ButtonItem[] }>()
  const list = useQuery({
    queryKey: key, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => (await request<ButtonItem[]>(path, { signal })).dataResponse,
  })
  const search = useProductSearch(keyword)
  const save = useMutation({
    mutationFn: async (body: { expected: number[]; ids: number[] }) =>
      (await request<ButtonItem[]>(path, { method: 'PUT', body })).dataResponse,
    onSuccess: data => {
      client.setQueryData(key, data)
      setDraft(undefined)
      void client.invalidateQueries({ queryKey: productKeys.all })
    },
  })
  const items = draft?.items ?? list.data ?? []
  function change(next: ButtonItem[]) {
    save.reset()
    setDraft({ expected: draft?.expected ?? items.map(item => item.id), items: next })
  }
  function move(index: number, delta: number) {
    const next = [...items]
    const [item] = next.splice(index, 1)
    if (!item) return
    next.splice(index + delta, 0, item)
    change(next)
  }
  const results = search.data?.items.filter(p => !items.some(item => item.id === p.id)) ?? []
  return <fieldset className="grid min-w-0 gap-3" disabled={save.isPending}>
    <p className="text-sm text-ink-muted">Mỗi lần chạm thêm một đơn vị cơ sở. Lưu danh sách này riêng với cấu hình cửa hàng.</p>
    {list.isPending && <p>Đang tải các nút…</p>}
    {list.isError && <p role="alert">Không tải được danh sách nút.</p>}
    {list.isSuccess && <>
      <label className="grid gap-1 font-semibold">Thêm sản phẩm
        <input type="search" value={keyword} onChange={e => setKeyword(e.target.value)}
          placeholder="Nhập tên hoặc mã vạch từ 2 ký tự" className="min-h-12 min-w-0 rounded-xl border border-line px-3 font-normal" />
      </label>
      {keyword.trim().length >= 2 && (search.isError ? <p role="alert">Không tìm được sản phẩm. Thử lại.</p>
        : search.isFetching ? <p>Đang tìm…</p> : !results.length ? <p>Không còn sản phẩm phù hợp để thêm.</p>
        : results.map(p => <button key={p.id} className={action + ' text-left'} type="button"
          onClick={() => { change([...items, { id: p.id, name: p.name, status: p.status }]); setKeyword('') }}>
          Thêm {p.name} · {formatMoney(p.baseSalePrice)} / {p.baseUnitName}
        </button>))}
      {!items.length && <p>Chưa có nút bán nhanh.</p>}
      <ol className="divide-y divide-line">
        {items.map((item, i) => <li key={item.id} className="flex flex-wrap items-center gap-2 py-2">
          <span className="min-w-0 flex-1 basis-48 break-words">{i + 1}. {item.name}
            {item.status !== 'active' && <span className="block text-bad">Gỡ sản phẩm chưa hoạt động trước khi lưu.</span>}
          </span>
          <button type="button" className={action} disabled={!i} aria-label={'Đưa lên ' + item.name} onClick={() => move(i, -1)}>Lên</button>
          <button type="button" className={action} disabled={i === items.length - 1} aria-label={'Đưa xuống ' + item.name} onClick={() => move(i, 1)}>Xuống</button>
          <button type="button" className={action} aria-label={'Gỡ ' + item.name} onClick={() => change(items.filter(p => p.id !== item.id))}>Gỡ</button>
        </li>)}
      </ol>
    </>}
    {save.isError && <p role="alert">{save.error.message}</p>}
    {save.isSuccess && <p role="status">Đã lưu. Mở lại quầy khi có mạng để nhận danh sách mới.</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className={action} onClick={() => { setDraft(undefined); save.reset(); void list.refetch() }}>Bỏ chỉnh sửa và tải lại</button>
      <button type="button" className="min-h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white disabled:opacity-50"
        disabled={!draft || !list.isSuccess || items.some(p => p.status !== 'active')}
        onClick={() => draft && save.mutate({ expected: draft.expected, ids: items.map(p => p.id) })}>Lưu nút bán nhanh</button>
    </div>
  </fieldset>
}

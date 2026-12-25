import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { db, enqueue, receipts, remember, type Snapshot } from '../src/offline/db'
import { reconcile } from '../src/offline/syncQueue'

const cash = (id: string): Snapshot => ({
  id, paymentMethod: 'cash', locationId: 1, lines: [{ qty: 2, name: 'Túi', unitPrice: 2000 }],
})
const saved = (id: string) => Response.json({ dataResponse: {
  ...cash(id), total: 4000, createdBy: 7, status: 'paid', isOffline: true, cashGiven: null,
  lines: [{ unitId: null, qty: 2, name: 'Túi', unitPrice: 2000 }],
} })
const send = () => reconcile('A', 7, new AbortController().signal, () => true, vi.fn())
afterEach(async () => {
  vi.unstubAllGlobals()
  await db.receipts.clear()
  await db.catalog.clear()
})

it('U01 rejects a damaged catalog without replacing the last valid snapshot', async () => {
  const original = { generatedAt: new Date().toISOString(), locationId: 1, items: [] }
  await remember('A', original)
  await expect(async () => remember('A', { ...original, items: null! })).rejects.toThrow()
  expect(await db.catalog.get('A')).toEqual(original)
})

it('U05 a 429 freezes retries until Retry-After has elapsed', async () => {
  const fetcher = vi.fn(async () => Response.json({}, { status: 429, headers: { 'Retry-After': '120' } }))
  vi.stubGlobal('fetch', fetcher)
  await enqueue('A', cash('one'), 4000)
  const now = Date.now()
  await send()
  await send()
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect((await receipts('A'))[0]?.next).toBeGreaterThanOrEqual(now + 120000)
})

it('U05 isolates a rejected sale, checks response and continues with the next receipt', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ message: 'Giá thay đổi' }, { status: 409 }))
    .mockResolvedValueOnce(saved('two')).mockResolvedValueOnce(saved('wrong'))
  vi.stubGlobal('fetch', fetcher)
  for (const id of ['one', 'two', 'zzz']) await enqueue('A', cash(id), 4000)
  await send()
  const result = await receipts('A')
  expect(result.map(r => r.id)).toEqual(['one', 'zzz'])
  expect(result.every(r => !!r.issue)).toBe(true)
})

it('U03 competing tabs send only once even without Web Locks', async () => {
  await enqueue('A', cash('one'), 4000)
  const fetcher = vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve, 40))
    return saved('one')
  })
  vi.stubGlobal('fetch', fetcher)
  await Promise.all([send(), send()])
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(await receipts('A')).toEqual([])
})

it('U06 switching accounts does not send a different queue', async () => {
  await enqueue('B', cash('other'), 4000)
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  await send()
  expect(fetcher).not.toHaveBeenCalled()
  expect(await receipts('B')).toHaveLength(1)
})

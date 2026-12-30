import { useEffect, useState, useSyncExternalStore } from 'react'
import { liveQuery } from 'dexie'
import { useQueryClient } from '@tanstack/react-query'
import { request } from '../api/client'
import { useAuthStore } from '../stores/useAuthStore'
import { useCartStore } from '../stores/useCartStore'
import { db, receipts, remember, type Catalog, type Receipt } from './db'
import { reconcile } from './syncQueue'

function subscribe(update: () => void) {
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  return () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine)
}

export function receiptAccount(userId: number | undefined) {
  return (import.meta.env.VITE_API_BASE_URL || location.origin) + '/' + userId
}

export function useOfflineSales() {
  const session = useAuthStore(s => s.session)
  const userId = session?.user.id
  const loginId = session?.loginId
  const account = receiptAccount(userId)
  const online = useOnline()
  const [state, setState] = useState<{ account: string; catalog?: Catalog; rows: Receipt[] }>()
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now)
  const client = useQueryClient()

  useEffect(() => {
    if (!userId) return
    const stream = liveQuery(async () => ({ account, catalog: await db.catalog.get(account), rows: await receipts(account) }))
    const sub = stream.subscribe({
      next: result => {
        const cart = useCartStore.getState()
        if (useAuthStore.getState().session?.user.id === userId && result.rows.some(row => row.id === cart.saleId))
          cart.reset()
        setState(result)
      },
      error: () => setMessage('Không mở được bộ nhớ trên máy.'),
    })
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(timer); sub.unsubscribe() }
  }, [account, userId])

  useEffect(() => {
    if (!online || !userId) return
    const controller = new AbortController()
    const signal = controller.signal
    const active = () => {
      const current = useAuthStore.getState().session
      return current?.user.id === userId && current.loginId === loginId && !signal.aborted
    }
    async function refresh() {
      try {
        const { dataResponse } = await request<Catalog>('/api/sales/offline-catalog', { signal })
        if (active()) await remember(account, dataResponse)
      } catch {
        if (active()) setMessage('Chưa cập nhật được danh mục ngoại tuyến.')
      }
    }
    void refresh()
    const interval = setInterval(refresh, 300000)
    return () => { clearInterval(interval); controller.abort() }
  }, [account, online, userId, loginId])

  const rows = state?.account === account ? state.rows : []
  const pending = rows.find(row => !row.issue)?.id
  useEffect(() => {
    if (!online || !userId || !pending) return
    const controller = new AbortController()
    const active = () => {
      const current = useAuthStore.getState().session
      return current?.user.id === userId && current.loginId === loginId && !controller.signal.aborted
    }
    let running = false
    async function send() {
      if (running || !active()) return
      running = true
      try {
        await reconcile(account, userId!, controller.signal, active, sale => {
          if (!active()) return
          setMessage('Đã ghi nhận ' + sale.code + '. ' + sale.warnings.join(' '))
          for (const key of ['sales', 'reports', 'products', 'transfers', 'stock'])
            void client.invalidateQueries({ queryKey: [key] })
        })
      } catch {
        if (active()) setMessage('Chưa đối chiếu được hóa đơn trên máy.')
      } finally { running = false }
    }
    void send()
    const timer = setInterval(send, 3000)
    return () => { clearInterval(timer); controller.abort() }
  }, [account, userId, loginId, online, pending, client])

  const saved = state?.account === account ? state.catalog : undefined
  const catalog = saved && now - Date.parse(saved.generatedAt) <= 86400000 ? saved : undefined
  return { account, online, catalog, rows, message, setMessage }
}

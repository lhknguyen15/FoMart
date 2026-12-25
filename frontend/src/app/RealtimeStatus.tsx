import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/useAuthStore'
import { connect, type Change } from './changeConnection'

const all: Change = { stock: true, sales: true }

export function RealtimeStatus({ showWarning = true }: { showWarning?: boolean }) {
  const client = useQueryClient()
  const token = useAuthStore(state => state.session?.accessToken)
  const [online, setOnline] = useState<boolean | null>(null)
  const [offline, setOffline] = useState(() => !navigator.onLine)

  useEffect(() => {
    if (!token) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const queued = new Set<string>()
    const current = () => live && useAuthStore.getState().session?.accessToken === token

    // Hủy cả lượt tải đầu còn chạy để phản hồi trước commit không che dữ liệu mới.
    async function flush() {
      timer = undefined
      const keys = [...queued]
      queued.clear()
      if (!current()) return
      // Chỉ hủy lượt đọc đang hiển thị. fetchQuery của máy quét phải hoàn tất.
      await Promise.all(keys.map(key => client.cancelQueries({ queryKey: [key], type: 'active' })))
      if (!current()) return
      await Promise.all(keys.map(key => client.invalidateQueries({ queryKey: [key] })))
    }
    function changed({ stock, sales }: Change) {
      if (!current()) return
      if (sales) queued.add('sales')
      if (stock) queued.add('products').add('stock').add('transfers')
      timer ??= setTimeout(flush, 80)
    }
    function reconcile() {
      if (document.visibilityState !== 'hidden') changed(all)
    }
    function lostNetwork() {
      setOffline(true)
    }
    function restoredNetwork() {
      setOffline(false)
      reconcile()
    }
    const stop = connect(changed, ready => {
      if (!current()) return
      setOnline(ready)
      if (ready) changed(all)
    })
    const interval = setInterval(reconcile, 30000)
    document.addEventListener('visibilitychange', reconcile)
    window.addEventListener('offline', lostNetwork)
    window.addEventListener('online', restoredNetwork)
    return () => {
      live = false
      stop()
      clearTimeout(timer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', reconcile)
      window.removeEventListener('offline', lostNetwork)
      window.removeEventListener('online', restoredNetwork)
    }
  }, [client, token])

  if (!token) return null
  if (!offline && online !== false) return <span hidden data-sync={online ? 'online' : 'connecting'} />
  if (!showWarning) return null
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/50 bg-warn/10 px-3 py-2">
      <span role="status">Đang kết nối lại. Dữ liệu có thể chưa cập nhật.</span>
      <button type="button" className="min-h-12 rounded-lg border border-line bg-surface px-3 font-semibold"
        onClick={() => void client.invalidateQueries({ predicate: query => ['stock','products','sales','transfers'].includes(String(query.queryKey[0])) })}>
        Làm mới dữ liệu
      </button>
    </div>
  )
}

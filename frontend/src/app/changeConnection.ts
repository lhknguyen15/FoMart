import { HttpTransportType, HubConnectionBuilder, LogLevel } from '@microsoft/signalr'
import { useAuthStore } from '../stores/useAuthStore'

export type Change = { stock: boolean, sales: boolean }

export function connect(changed: (flags: Change) => void, state: (online: boolean) => void) {
  const token = useAuthStore.getState().session?.accessToken
  const connection = new HubConnectionBuilder()
    .withUrl(new URL((import.meta.env.VITE_API_BASE_URL ?? '') + '/api/hubs/changes', window.location.origin).href, {
      transport: HttpTransportType.LongPolling,
      withCredentials: false,
      accessTokenFactory: () => current() ? token! : '',
    })
    .configureLogging(LogLevel.None)
    .build()
  let stopped = false
  let delay = 1000
  let timer: ReturnType<typeof setTimeout> | undefined
  function current() {
    return !stopped && !!token && useAuthStore.getState().session?.accessToken === token
  }
  function retry() {
    if (!current() || timer !== undefined) return
    state(false)
    timer = setTimeout(start, delay)
    delay = Math.min(delay * 2, 30000)
  }
  async function start() {
    timer = undefined
    if (!current()) return
    try {
      await connection.start()
      if (!current()) return
      delay = 1000
      state(true)
    } catch { retry() }
  }
  connection.on('DataChanged', changed)
  connection.onclose(retry)
  void start()
  return () => {
    stopped = true
    clearTimeout(timer)
    connection.off('DataChanged', changed)
    void connection.stop().catch(() => undefined)
  }
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { logout, sessionTiming, type SessionTiming } from '../api/auth'
import { syncSession, useAuthStore } from '../stores/useAuthStore'

const warningMs = 30000
const inputs = ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove', 'fomart-scan']

function Warning({ seconds, resume, lock, error }: {
  seconds: number, resume: () => void, lock: () => void, error: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    const previous = document.activeElement
    if (element.showModal) element.showModal()
    else element.setAttribute('open', '')
    element.querySelector('button')?.focus()
    return () => {
      element.close?.()
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [])
  return <dialog ref={dialog} aria-labelledby="idle-title" aria-describedby="idle-message" onCancel={e => e.preventDefault()}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[min(26rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/60">
    <div className="grid gap-4">
      <h2 id="idle-title" className="text-xl font-bold">Sắp khóa màn hình</h2>
      <p id="idle-message">Thay đổi chưa lưu sẽ bị mất. Giỏ hàng được giữ cho bạn trên máy này.</p>
      <p role="timer" aria-live="off" className="text-center text-3xl font-bold tabular-nums">00:{String(seconds).padStart(2, '0')}</p>
      {error && <p role="alert">Chưa kết nối được. Hãy thử lại trước khi hết giờ.</p>}
      <button type="button" className="min-h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white" onClick={resume}>Tiếp tục làm việc</button>
      <button type="button" className="min-h-12 rounded-xl border border-line px-4 font-semibold" onClick={lock}>Khóa ngay</button>
    </div>
  </dialog>
}

export function IdleGuard({ loginId, children }: { loginId: string, children: ReactNode }) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState(false)
  const [verified, setVerified] = useState(false)
  const actions = useRef({ retry: () => {}, lock: () => {}, resume: () => {} })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const key = 'fomart-idle:' + loginId
    let deadline = 0
    let serverStamp = 0
    let timer = 0
    let trailing = 0
    let lastSent = 0
    let requestId = 0
    let ready = false
    let extending = false
    const current = () => !signal.aborted && useAuthStore.getState().session?.loginId === loginId

    function lock(manual = false) {
      syncSession()
      if (!current()) return
      const state = useAuthStore.getState()
      if (manual && state.session) void logout(state.session.refreshToken).catch(() => undefined)
      sessionStorage.setItem('fomart-locked', String(state.session!.user.id))
      localStorage.removeItem(key)
      state.signOut()
    }

    function tick() {
      clearTimeout(timer)
      if (!current() || !deadline) return
      const left = deadline - Date.now()
      if (left <= 0) return lock()
      setSeconds(left <= warningMs ? Math.ceil(left / 1000) : 0)
      timer = window.setTimeout(tick, left > warningMs ? left - warningMs : Math.min(left, 1000))
    }

    function apply(stamp: number, until: number) {
      if (!current() || !Number.isFinite(until) || stamp < serverStamp) return
      serverStamp = stamp
      deadline = until
      tick()
    }

    function accept(data: SessionTiming, start: number) {
      const stamp = Date.parse(data.serverNow)
      const until = start + (Date.parse(data.idleExpiresAt) - stamp)
      if (!Number.isFinite(until)) throw new Error('Invalid session timing')
      if (stamp < serverStamp) return
      apply(stamp, until)
      if (current()) localStorage.setItem(key, JSON.stringify({ stamp, until }))
    }

    // Chỉ tiếp tục ở quầy đến hạn đã xác minh. Không gia hạn khi máy chủ chưa trả lời.
    function resumeTillOffline() {
      if (navigator.onLine || window.location.pathname !== '/' || !current()) return false
      try {
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
        const session = useAuthStore.getState().session
        if (!session || !Number.isFinite(saved?.stamp) || !Number.isFinite(saved?.until)) return false
        const until = Math.min(saved.until, deadline || saved.until, Date.parse(session.accessTokenExpiresAt))
        if (!Number.isFinite(until) || until <= Date.now() || until - Date.now() > 480 * 60000) return false
        apply(saved.stamp, until)
        if (!current() || deadline <= Date.now()) return false
        ready = true
        setVerified(true)
        setPhase('ready')
        return true
      } catch { return false }
    }

    async function check(activity: boolean) {
      if (!current() || (activity && extending)) return
      const start = Date.now()
      if (deadline && start >= deadline) return lock()
      if (!activity && resumeTillOffline()) return
      const id = ++requestId
      if (activity) {
        extending = true
        lastSent = start
      } else {
        ready = false
        setPhase('loading')
      }
      try {
        const data = await sessionTiming(activity, signal)
        if (!current() || id !== requestId) return
        if (deadline && Date.now() >= deadline) return lock()
        accept(data, start)
        setVerified(true)
        ready = true
        setPhase('ready')
        setFailed(false)
      } catch {
        if (!current() || id !== requestId) return
        if (activity) setFailed(true)
        else setPhase('error')
      } finally {
        if (activity) extending = false
      }
    }

    function input(event: Event) {
      if (!current()) return
      if (deadline && Date.now() >= deadline) {
        event.preventDefault()
        event.stopImmediatePropagation()
        lock()
        return
      }
      if (!ready || document.hidden || deadline - Date.now() <= warningMs) {
        if (event.type === 'fomart-scan') event.preventDefault()
        return
      }
      if (!event.isTrusted && event.type !== 'fomart-scan') return
      clearTimeout(trailing)
      const remaining = lastSent + 2000 - Date.now()
      if (remaining <= 0 && !extending) void check(true)
      else trailing = window.setTimeout(() => void check(true), Math.max(remaining, 100))
    }

    function visibility() {
      syncSession()
      if (!current()) return
      if (document.hidden) {
        ++requestId
        ready = false
        setPhase('loading')
      } else void check(false)
    }
    function storage(event: StorageEvent) {
      if (event.key !== key || !event.newValue) return
      const { stamp, until } = JSON.parse(event.newValue)
      apply(stamp, until)
    }
    actions.current = {
      retry: () => void check(false), resume: () => void check(true), lock: () => lock(true),
    }
    for (const name of inputs) window.addEventListener(name, input, { signal, capture: true })
    window.addEventListener('storage', storage, { signal })
    window.addEventListener('online', () => { if (!document.hidden) void check(false) }, { signal })
    document.addEventListener('visibilitychange', visibility, { signal })
    window.addEventListener('fomart-policy-changed', visibility, { signal })
    window.addEventListener('pageshow', event => { if (event.persisted) visibility() }, { signal })
    sessionStorage.removeItem('fomart-locked')
    void check(false)
    return () => {
      controller.abort()
      clearTimeout(timer)
      clearTimeout(trailing)
    }
  }, [loginId])

  return <>
    {phase === 'loading' && <p role="status" className="p-5">Đang kiểm tra phiên…</p>}
    {phase === 'error' && <div className="p-5">
      <p role="alert">Không thể kiểm tra phiên. Kiểm tra kết nối rồi thử lại.</p>
      <button className="min-h-12 px-4 font-semibold" onClick={() => actions.current.retry()}>Thử lại</button>
      <button className="min-h-12 px-4 font-semibold" onClick={() => actions.current.lock()}>Khóa ngay</button>
    </div>}
    {verified && <div hidden={phase !== 'ready'} className={phase === 'ready' ? 'contents' : undefined}>{children}</div>}
    {seconds > 0 && phase === 'ready' && <Warning seconds={seconds} error={failed}
      lock={() => actions.current.lock()} resume={() => actions.current.resume()} />}
  </>
}

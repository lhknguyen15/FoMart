import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { createTransfer, suggestions, transferHistory, type Transfer, type TransferRequest } from '../../../api/transfers'
import { ApiError } from '../../../api/types'
import { useAuthStore } from '../../../stores/useAuthStore'

export function useSuggestions(from: number, to: number, page: number) {
  return useQuery({
    queryKey: ['transfers', 'suggestions', from, to, page],
    queryFn: ({ signal }) => suggestions(from, to, page, signal),
    enabled: from > 0 && to > 0 && from !== to,
    staleTime: 0,
  })
}

export function useTransferHistory(place: string, auto: string, page: number) {
  return useQuery({
    queryKey: ['transfers', 'history', place, auto, page],
    queryFn: ({ signal }) => transferHistory(place, auto, page, signal),
    staleTime: 0,
  })
}

// Chỉ giữ payload của lần gửi chưa xác định kết quả. Không lưu thông tin đăng nhập.
export function useTransferSubmit(userId: number) {
  const client = useQueryClient()
  const key = 'fomart-transfer:' + userId
  const [pending, setPending] = useState<TransferRequest | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(key) ?? 'null') }
    catch { return null }
  })
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<Transfer | null>(null)

  async function submit(input: TransferRequest, clear: () => void) {
    if (sending.current || useAuthStore.getState().session?.user.id !== userId) return
    sending.current = true
    setBusy(true)
    setError('')
    setSaved(null)
    try {
      try { sessionStorage.setItem(key, JSON.stringify(input)) }
      catch { setError('Không lưu được mã yêu cầu trên máy. Hãy bật lưu trữ trước khi chuyển.'); return }
      const result = await createTransfer(input)
      sessionStorage.removeItem(key)
      setPending(null)
      if (useAuthStore.getState().session?.user.id !== userId) return
      setSaved(result)
      clear()
      for (const topic of ['transfers', 'stock', 'products', 'locations', 'reports', 'order-suggestions', 'stock-counts']) {
        void client.invalidateQueries({ queryKey: [topic] })
      }
    } catch (cause) {
      if (cause instanceof ApiError && [400, 403, 404, 409].includes(cause.status)) {
        sessionStorage.removeItem(key)
        setPending(null)
        setError(cause.message)
        void client.invalidateQueries({ queryKey: ['transfers'] })
      } else {
        setPending(input)
        setError('Chưa xác nhận được kết quả. Kiểm tra lịch sử hoặc gửi lại cùng phiếu.')
      }
    } finally {
      setBusy(false)
      sending.current = false
    }
  }
  return { pending, busy, error, saved, submit, clearFeedback: () => { setError(''); setSaved(null) } }
}

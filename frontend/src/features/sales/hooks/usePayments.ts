import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getPaymentUpdates, type PaymentUpdate } from '../../../api/payments'
import { scanFeedback } from '../../../lib/feedback'

export function usePayments() {
  return useQuery({ queryKey: ['sales', 'payment-updates'], queryFn: ({ signal }) => getPaymentUpdates(signal) })
}

export function usePaymentNotice() {
  const { data, isFetchedAfterMount } = usePayments()
  const previous = useRef<Set<string> | undefined>(undefined)
  const [notice, setNotice] = useState<PaymentUpdate>()
  useEffect(() => {
    if (!isFetchedAfterMount || !Array.isArray(data)) return
    const before = previous.current
    previous.current = new Set(data.filter(row => row.status === 'matched').map(row => row.saleId))
    if (!before) return
    const next = data.find(row => row.status === 'matched' && !before.has(row.saleId))
    if (!next) return
    const timer = setTimeout(() => {
      setNotice(next)
      scanFeedback('ok')
    }, 0)
    return () => clearTimeout(timer)
  }, [data, isFetchedAfterMount])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(undefined), 10000)
    return () => clearTimeout(timer)
  }, [notice])
  return notice && data?.some(row => row.saleId === notice.saleId) ? notice : undefined
}

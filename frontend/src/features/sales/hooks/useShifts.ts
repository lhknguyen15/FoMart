import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { request } from '../../../api/client'
import type { PagedResult } from '../../../api/types'
import { useAuthStore } from '../../../stores/useAuthStore'
import { receiptAccount, useOnline } from '../../../offline/useOfflineSales'

export interface Totals {
  paidCount: number
  cash: number
  transfer: number
  pendingCount: number
  pending: number
  total: number
}

export interface Shift {
  id: string
  sellerId: number
  sellerName: string
  openedAt: string
  closedAt: string | null
  closedBy: number | null
  reason: string | null
  version: string
  current: Totals
  handover: Totals | null
  changes: { code: string; previous: string | null; status: string; delta: number }[]
  pendingCodes: string[]
}

export function useShifts(all: boolean, page: number, active = false) {
  const session = useAuthStore(s => s.session)
  const online = useOnline()
  return useQuery({
    queryKey: ['sales', 'shifts', session?.loginId, session?.user.id, all, page, active],
    enabled: !!session && online,
    refetchInterval: 30000,
    queryFn: async ({ signal }) => (await request<PagedResult<Shift>>(
      `/api/shifts?all=${all}&page=${page}&active=${active}`, { signal })).dataResponse,
  })
}

function cacheKey(user: number) {
  return 'active-shift:' + receiptAccount(user)
}

export function rememberShift(user: number, id?: string) {
  try { localStorage.setItem(cacheKey(user), id ?? '') } catch { /* Private browsing */ }
}

export function useActiveShift() {
  const user = useAuthStore(s => s.session?.user.id)
  const query = useShifts(false, 1, true)
  const items = query.data?.items
  const id = items?.[0]?.id
  useEffect(() => {
    if (user && items) rememberShift(user, id)
  }, [user, items, id])
  let cached = null
  try { if (user) cached = localStorage.getItem(cacheKey(user)) } catch { /* Storage unavailable */ }
  return { shiftId: items ? id : cached || undefined, known: !!items || cached !== null, refresh: query.refetch }
}

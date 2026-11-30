import { useQuery } from '@tanstack/react-query'
import { getOverview } from '../../../api/report'
import { useAuthStore } from '../../../stores/useAuthStore'

export const reportKeys = { all: ['reports'] as const, overview: ['reports', 'overview'] as const }

// Server quyết định ngày hiện tại; tự làm mới khi mở trang và mỗi phút.
export function useOverview() {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.overview, queryFn: ({ signal }) => getOverview(signal),
    enabled: owner, staleTime: 30_000, refetchInterval: 60_000 })
}

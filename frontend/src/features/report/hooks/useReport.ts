import { useQuery } from '@tanstack/react-query'
import { getOverview, getRevenue, getGrossProfit } from '../../../api/report'
import { useAuthStore } from '../../../stores/useAuthStore'

export const reportKeys = {
  all: ['reports'] as const,
  overview: ['reports', 'overview'] as const,
  revenue: (from: string, to: string) => ['reports', 'revenue', from, to] as const,
  grossProfit: (from: string, to: string) => ['reports', 'gross-profit', from, to] as const,
}

// Server quyết định ngày hiện tại; tự làm mới khi mở trang và mỗi phút.
export function useOverview() {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.overview, queryFn: ({ signal }) => getOverview(signal),
    enabled: owner, staleTime: 30_000, refetchInterval: 60_000 })
}

// Không giữ báo cáo khoảng cũ khi đổi ngày; tránh gắn nhầm số liệu vào bộ lọc mới.
export function useRevenue(range?: { from: string; to: string }) {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.revenue(range?.from ?? '', range?.to ?? ''),
    queryFn: ({ signal }) => getRevenue(range!.from, range!.to, signal),
    enabled: owner && !!range, staleTime: 30_000 })
}

// Chỉ owner, không giữ số liệu khoảng cũ dưới bộ lọc mới.
export function useGrossProfit(range?: { from: string; to: string }) {
  const owner = useAuthStore(state => state.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.grossProfit(range?.from ?? '', range?.to ?? ''),
    queryFn: ({ signal }) => getGrossProfit(range!.from, range!.to, signal), enabled: owner && !!range, staleTime: 30_000 })
}

import { useQuery } from '@tanstack/react-query'
import { getOverview, getRevenue, getGrossProfit, getBestSellers, getSlowMoving, getInventoryValue, getLoss, getRecordingRate, type InventoryValueGroup, type LossGroup } from '../../../api/report'
import { useAuthStore } from '../../../stores/useAuthStore'

export const reportKeys = {
  recordingRate: (from: string, to: string) => ['reports', 'recording-rate', from, to] as const,
  loss: (from: string, to: string, groupBy: string, page: number, pageSize: number) => ['reports', 'loss', from, to, groupBy, page, pageSize] as const,
  inventoryValue: (groupBy: string, page: number, pageSize: number) => ['reports', 'inventory-value', groupBy, page, pageSize] as const,
  slowMoving: (days: number, page: number, pageSize: number) => ['reports', 'slow-moving', days, page, pageSize] as const,
  bestSellers: (from: string, to: string, metric: string, limit: number) => ['reports', 'best-sellers', from, to, metric, limit] as const,
  all: ['reports'] as const,
  overview: ['reports', 'overview'] as const,
  revenue: (from: string, to: string) => ['reports', 'revenue', from, to] as const,
  grossProfit: (from: string, to: string) => ['reports', 'gross-profit', from, to] as const,
}

// RR-D5: trang chỉ là trạng thái hiển thị, cache theo kỳ, không giữ số liệu kỳ trước.
export function useRecordingRate(range?: { from: string; to: string }) {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.recordingRate(range?.from ?? '', range?.to ?? ''),
    queryFn: ({ signal }) => getRecordingRate(range!.from, range!.to, signal), enabled: owner && !!range, staleTime: 30_000 })
}

// Mỗi kỳ/cách nhóm/trang có cache riêng; không giữ dữ liệu view cũ dưới nhãn mới.
export function useLoss(filter?: { from: string; to: string; groupBy: LossGroup; page: number; pageSize: number }) {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.loss(filter?.from ?? '', filter?.to ?? '', filter?.groupBy ?? '', filter?.page ?? 1, filter?.pageSize ?? 25),
    queryFn: ({ signal }) => getLoss(filter!.from, filter!.to, filter!.groupBy, filter!.page, filter!.pageSize, signal), enabled: owner && !!filter, staleTime: 30_000 })
}

// Không gắn nhóm/trang cũ vào chế độ xem mới; queryKey bao gồm toàn bộ filter.
export function useInventoryValue(filter?: { groupBy: InventoryValueGroup; page: number; pageSize: number }) {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.inventoryValue(filter?.groupBy ?? '', filter?.page ?? 1, filter?.pageSize ?? 25),
    queryFn: ({ signal }) => getInventoryValue(filter!.groupBy, filter!.page, filter!.pageSize, signal), enabled: owner && !!filter, staleTime: 30_000 })
}

// Chỉ owner; không giữ số liệu N/trang cũ dưới bộ lọc mới.
export function useSlowMoving(filter?: { days: number; page: number; pageSize: number }) {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.slowMoving(filter?.days ?? 30, filter?.page ?? 1, filter?.pageSize ?? 25),
    queryFn: ({ signal }) => getSlowMoving(filter!.days, filter!.page, filter!.pageSize, signal), enabled: owner && !!filter, staleTime: 30_000 })
}

export function useBestSellers(filter?: { from: string; to: string; metric: 'quantity' | 'revenue'; limit: number }) {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  return useQuery({ queryKey: reportKeys.bestSellers(filter?.from ?? '', filter?.to ?? '', filter?.metric ?? '', filter?.limit ?? 10),
    queryFn: ({ signal }) => getBestSellers(filter!.from, filter!.to, filter!.metric, filter!.limit, signal), enabled: owner && !!filter, staleTime: 30_000 })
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

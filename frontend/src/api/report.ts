import { request } from './client'

export interface OverviewResponse {
  date: string
  updatedAt: string
  sales: {
    revenue: number; paidCount: number
    cashRevenue: number; cashCount: number
    transferRevenue: number; transferCount: number
    cancelledCount: number; pendingCount: number
  }
  attention: {
    lowStockProducts: number; negativeStockProducts: number; needsCountProducts: number
    expiredLots: number; nearExpiryLots: number; expiryWarnDays: number
    pendingDisposals: number; pendingStockCounts: number
  }
}

// Tổng quan hôm nay theo giờ Việt Nam, chỉ dành cho chủ tiệm (UC-10).
export async function getOverview(signal?: AbortSignal): Promise<OverviewResponse> {
  return (await request<OverviewResponse>('/api/reports/overview', { signal })).dataResponse
}

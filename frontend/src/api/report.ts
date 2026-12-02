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

export interface RevenueTotalsResponse {
  revenue: number; paidCount: number
  cashRevenue: number; cashCount: number
  transferRevenue: number; transferCount: number
}
export interface RevenueDayResponse { date: string; totals: RevenueTotalsResponse }
export interface RevenueEmployeeResponse { userId: number; userName: string; totals: RevenueTotalsResponse }
export interface RevenueReportResponse {
  from: string; to: string; updatedAt: string
  summary: RevenueTotalsResponse
  days: RevenueDayResponse[]
  employees: RevenueEmployeeResponse[]
}

// SC-14: khoảng ngày nhận tiền theo giờ Việt Nam, chỉ owner.
export async function getRevenue(from: string, to: string, signal?: AbortSignal): Promise<RevenueReportResponse> {
  const query = new URLSearchParams({ from, to })
  return (await request<RevenueReportResponse>(`/api/reports/revenue?${query}`, { signal })).dataResponse
}

export interface GrossProfitTotalsResponse {
  revenue: number; paidCount: number; lineCount: number
  knownRevenue: number; unknownRevenue: number; unknownLineCount: number
  isComplete: boolean; knownCost: number; knownProfit: number
  cost: number | null; profit: number | null
}
export interface GrossProfitGroupResponse {
  kind: 'product' | 'category' | 'uncategorized' | 'undeclared'
  id: number | null; name: string; totals: GrossProfitTotalsResponse
}
export interface GrossProfitReportResponse {
  from: string; to: string; updatedAt: string; summary: GrossProfitTotalsResponse
  products: GrossProfitGroupResponse[]; categories: GrossProfitGroupResponse[]
  productAdjustment: { cost: number; profit: number }
  categoryAdjustment: { cost: number; profit: number }
}
// Contract khóa trước code, BR-08: vốn đầy đủ nullable; không tự tính lại từ nhóm.
export async function getGrossProfit(from: string, to: string, signal?: AbortSignal): Promise<GrossProfitReportResponse> {
  const query = new URLSearchParams({ from, to })
  return (await request<GrossProfitReportResponse>(`/api/reports/gross-profit?${query}`, { signal })).dataResponse
}

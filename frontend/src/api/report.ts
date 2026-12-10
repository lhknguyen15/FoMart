import { request } from './client'

export type LossGroup = 'reason' | 'product' | 'location'
export interface LossTotalsResponse {
  lineCount: number; documentCount: number; productCount: number; unknownLineCount: number
  unknownCostLineCount: number; unattributedLineCount: number; isComplete: boolean; knownLoss: string; loss: string | null
}
export interface LossItemResponse {
  key: string; kind: LossGroup; id: number | null; name: string; source: string | null; reason: string | null
  baseQty: string | null; unknownBaseQty: string | null; baseUnitName: string | null; totals: LossTotalsResponse
}
export interface LossReportResponse {
  from: string; to: string; updatedAt: string; groupBy: LossGroup; page: number; pageSize: number
  totalCount: number; totalPages: number; summary: LossTotalsResponse
  sourceBreakdown: { source: 'disposal' | 'count'; totals: LossTotalsResponse }[]; knownLossAdjustment: string; items: LossItemResponse[]
}
// LS-D4: tiền và lượng mất giữ nguyên chuỗi, bao gồm tiền vượt Int64.
export async function getLoss(from: string, to: string, groupBy: LossGroup, page: number, pageSize: number, signal?: AbortSignal): Promise<LossReportResponse> {
  const query = new URLSearchParams({ from, to, groupBy, page: String(page), pageSize: String(pageSize) })
  return (await request<LossReportResponse>(`/api/reports/loss?${query}`, { signal })).dataResponse
}

export type InventoryValueGroup = 'product' | 'location' | 'category'
export interface InventoryValueTotalsResponse {
  stockRowCount: number; productCount: number; unknownStockRowCount: number; unknownProductCount: number
  negativeStockRowCount: number; isComplete: boolean; knownValue: string; value: string | null
}
export interface InventoryValueItemResponse {
  kind: InventoryValueGroup | 'uncategorized'; id: number | null; name: string
  baseQty: string | null; baseUnitName: string | null; totals: InventoryValueTotalsResponse
}
export interface InventoryValueReportResponse {
  date: string; updatedAt: string; groupBy: InventoryValueGroup; page: number; pageSize: number
  totalCount: number; totalPages: number; summary: InventoryValueTotalsResponse
  knownValueAdjustment: string; items: InventoryValueItemResponse[]
}
// IV-D3: tiền và số lượng giữ nguyên chuỗi, không chuyển qua Number.
export async function getInventoryValue(groupBy: InventoryValueGroup, page: number, pageSize: number, signal?: AbortSignal): Promise<InventoryValueReportResponse> {
  const query = new URLSearchParams({ groupBy, page: String(page), pageSize: String(pageSize) })
  return (await request<InventoryValueReportResponse>(`/api/reports/inventory-value?${query}`, { signal })).dataResponse
}

export interface SlowMovingItemResponse {
  productId: number; name: string; categoryId: number | null; categoryName: string | null
  baseUnitName: string; baseQty: string; lastPaidAt: string | null; idleDays: number | null; hasNegativeStock: boolean
}
export interface SlowMovingReportResponse {
  date: string; days: number; windowFrom: string; updatedAt: string
  page: number; pageSize: number; totalCount: number; totalPages: number
  summary: { productCount: number; neverSoldProductCount: number; negativeStockProductCount: number }
  items: SlowMovingItemResponse[]
}
// SM-D5: chỉ chuyển chuỗi số lượng qua BigInt khi hiển thị, không ép Number.
export async function getSlowMoving(days: number, page: number, pageSize: number, signal?: AbortSignal): Promise<SlowMovingReportResponse> {
  const query = new URLSearchParams({ days: String(days), page: String(page), pageSize: String(pageSize) })
  return (await request<SlowMovingReportResponse>(`/api/reports/slow-moving?${query}`, { signal })).dataResponse
}

export interface BestSellerItemResponse {
  rank: number; productId: number; name: string; categoryId: number | null; categoryName: string | null
  baseUnitName: string; baseQty: string | null; revenue: string; paidCount: number; lineCount: number; unknownQuantityLineCount: number
}
export interface BestSellersReportResponse {
  from: string; to: string; metric: 'quantity' | 'revenue'; limit: number; updatedAt: string
  summary: { revenue: string; declaredRevenue: string; undeclaredRevenue: string; topRevenue: string; otherRevenue: string
    paidCount: number; lineCount: number; productCount: number; undeclaredLineCount: number; undeclaredPaidCount: number; unknownQuantityLineCount: number; unknownQuantityProductCount: number }
  items: BestSellerItemResponse[]
}
export async function getBestSellers(from: string, to: string, metric: 'quantity' | 'revenue', limit: number, signal?: AbortSignal): Promise<BestSellersReportResponse> {
  const query = new URLSearchParams({ from, to, metric, limit: String(limit) })
  return (await request<BestSellersReportResponse>(`/api/reports/best-sellers?${query}`, { signal })).dataResponse
}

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
export interface RecordingRateTotals {
  recordedRevenue: string; knownUnrecordedRevenue: string; unrecordedRevenue: string | null
  estimatedTotalRevenue: string | null; recordingRateBasisPoints: number | null
  rateStatus: 'available' | 'no_revenue' | 'missing_price'; isComplete: boolean
  paidCount: number; unrecordedLineCount: number; countDocumentCount: number; unrecordedProductCount: number
  unpricedLineCount: number; unpricedProductCount: number
}
export interface RecordingRateDay { date: string; totals: RecordingRateTotals }
export interface RecordingRateReportResponse {
  from: string; to: string; updatedAt: string; summary: RecordingRateTotals; days: RecordingRateDay[]
}
// UC-10: query ngày, không phân trang API; truyền signal để hủy request kỳ cũ.
export async function getRecordingRate(from: string, to: string, signal?: AbortSignal): Promise<RecordingRateReportResponse> {
  const query = new URLSearchParams({ from, to })
  return (await request<RecordingRateReportResponse>(`/api/reports/recording-rate?${query}`, { signal })).dataResponse
}

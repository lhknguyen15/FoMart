import { request } from './client'
import type { PagedResult } from './types'

// Application/DTO/Inventory/StockModels.cs

export type DocType = 'receipt' | 'receipt_cancel' | 'sale' | 'sale_cancel' | 'transfer_out' | 'transfer_in' | 'disposal' | 'count_adjust'
export type ExpiryWarning = 'near_expiry' | 'expired'

// Tồn của một lô tại một vị trí (đơn vị cơ sở). unitCost = null khi người xem bị ẩn giá vốn (BR-08) hoặc lô tạm.
export interface StockLotResponse {
  productId: number
  productName: string
  baseUnitName: string
  lotId: number
  lotKind: 'receipt' | 'provisional' | 'count_adjust'
  lotNo: string | null
  expiryDate: string | null
  receivedAt: string
  unitCost: number | null
  locationId: number
  locationName: string
  qty: number
  expiryWarning: ExpiryWarning | null
}

// Một dòng thẻ kho (mới nhất trước). balance = tồn sau biến động này.
export interface StockMoveResponse {
  id: number
  createdAt: string
  docType: DocType
  docCode: string
  lotId: number
  lotNo: string | null
  expiryDate: string | null
  locationId: number
  locationName: string
  qtyChange: number
  balance: number
  unitCost: number | null
  userName: string
  saleId: string | null
  receiptId: number | null
  disposalId: number | null
  countId: number | null
}

// GET /api/stock?productId=: tồn theo lô và vị trí của một sản phẩm (bỏ lô đã hết).
export async function getProductStock(productId: number, signal?: AbortSignal): Promise<StockLotResponse[]> {
  const url = `/api/stock?productId=${productId}&pageSize=200`
  const { dataResponse: first } = await request<PagedResult<StockLotResponse>>(url, { signal })
  const items = [...first.items]
  for (let page = 2; page <= first.totalPages; page++) {
    const next = await request<PagedResult<StockLotResponse>>(`${url}&page=${page}`, { signal })
    items.push(...next.dataResponse.items)
  }
  return items
}

// GET /api/stock/moves: thẻ kho một sản phẩm, có phân trang.
export async function getStockMoves(productId: number, page: number, signal?: AbortSignal): Promise<PagedResult<StockMoveResponse>> {
  const response = await request<PagedResult<StockMoveResponse>>(`/api/stock/moves?productId=${productId}&page=${page}&pageSize=30`, { signal })
  return response.dataResponse
}

export type StockExpiryFilter = 'warning' | 'expired' | 'near_expiry'

// GET /api/stock?expiry=: lô còn tồn đã hết hạn / sắp hết hạn trên toàn tiệm, hạn sớm nhất đứng đầu (UC-08).
export async function getExpiringLots(expiry: StockExpiryFilter, page: number, signal?: AbortSignal): Promise<PagedResult<StockLotResponse>> {
  const response = await request<PagedResult<StockLotResponse>>(`/api/stock?expiry=${expiry}&page=${page}&pageSize=50`, { signal })
  return response.dataResponse
}

// Tổng hợp hạn dùng. *Value = null khi người xem bị ẩn giá vốn (BR-08).
export interface StockExpirySummaryResponse {
  warnDays: number
  expiredLots: number
  expiredQty: number
  expiredValue: number | null
  nearLots: number
  nearQty: number
  nearValue: number | null
}

export async function getExpirySummary(signal?: AbortSignal): Promise<StockExpirySummaryResponse> {
  const response = await request<StockExpirySummaryResponse>('/api/stock/expiry-summary', { signal })
  return response.dataResponse
}

// ---- Xuất hủy (Application/DTO/Inventory/DisposalModels.cs, UC-08) ----

export type DisposalStatus = 'pending' | 'approved' | 'rejected'
export type DisposalReason = 'expired' | 'broken' | 'damaged' | 'other'

export interface DisposalListItemResponse {
  id: number
  code: string
  status: DisposalStatus
  lineCount: number
  totalBaseQty: number
  lossValue: number | null // tổn thất theo giá vốn (đồng); null khi chưa duyệt hoặc bị ẩn giá vốn (BR-08)
  createdByName: string
  createdAt: string
  decidedByName: string | null
  decidedAt: string | null
}

export interface DisposalLotResponse {
  lotId: number
  lotNo: string | null
  expiryDate: string | null
  qty: number
  unitCost: number | null
}

export interface DisposalLineResponse {
  id: number
  productId: number
  productName: string
  baseUnitName: string
  locationId: number
  locationName: string
  lotId: number | null // null = hệ thống chọn lô hạn sớm nhất khi duyệt
  lotNo: string | null
  expiryDate: string | null
  baseQty: number
  reason: DisposalReason
  note: string | null
  lossValue: number | null
  lots: DisposalLotResponse[] // lô đã trừ thật (sau khi duyệt)
}

export interface DisposalResponse {
  id: number
  code: string
  status: DisposalStatus
  note: string | null
  createdBy: number
  createdByName: string
  createdAt: string
  decidedByName: string | null
  decidedAt: string | null
  rejectReason: string | null
  costHidden: boolean
  lossValue: number | null
  lines: DisposalLineResponse[]
}

export interface DisposalLineRequest {
  productId: number
  locationId: number
  lotId: number | null
  baseQty: number
  reason: DisposalReason
  note: string | null
}

export interface CreateDisposalRequest {
  note: string | null
  lines: DisposalLineRequest[]
}

export async function searchDisposals(status: DisposalStatus | undefined, page: number, signal?: AbortSignal): Promise<PagedResult<DisposalListItemResponse>> {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' })
  if (status) query.set('status', status)
  const response = await request<PagedResult<DisposalListItemResponse>>(`/api/disposals?${query.toString()}`, { signal })
  return response.dataResponse
}

export async function getDisposal(id: number, signal?: AbortSignal): Promise<DisposalResponse> {
  const response = await request<DisposalResponse>(`/api/disposals/${id}`, { signal })
  return response.dataResponse
}

// Chủ tiệm lập: trừ tồn ngay (BR-15). Nhân viên lập: chờ duyệt (BR-21). 409 khi tồn không đủ.
export async function createDisposal(body: CreateDisposalRequest): Promise<{ disposal: DisposalResponse; message: string }> {
  const response = await request<DisposalResponse>('/api/disposals', { method: 'POST', body })
  return { disposal: response.dataResponse, message: response.message }
}

export async function approveDisposal(id: number): Promise<DisposalResponse> {
  const response = await request<DisposalResponse>(`/api/disposals/${id}/approve`, { method: 'POST' })
  return response.dataResponse
}

export async function rejectDisposal(id: number, reason: string): Promise<DisposalResponse> {
  const response = await request<DisposalResponse>(`/api/disposals/${id}/reject`, { method: 'POST', body: { reason } })
  return response.dataResponse
}

// ---- Kiểm kê (UC-09, SC-13) ----
export type StockCountStatus = 'counting' | 'submitted' | 'approved' | 'cancelled'
export type StockCountScope = 'location' | 'category' | 'suggested' | 'full'
export type CountReason = 'unrecorded_sale' | 'loss' | 'unknown' | 'unrecorded_receipt' | 'undelivered_sale' | 'other'
export interface StockCountListItemResponse {
  id: number; code: string; scopeType: StockCountScope; status: StockCountStatus
  locationName: string | null; categoryName: string | null
  lineCount: number; countedLines: number; createdByName: string; createdAt: string
}
export interface StockCountLineResponse {
  id: number; productId: number; productName: string; baseUnitName: string; trackExpiry: boolean
  locationId: number; locationName: string; countedQty: number | null; note: string | null
  systemQty: number | null; movesDuring: number | null; diff: number | null
  reason: CountReason | null; adjustUnitCost: number | null; adjustExpiryDate: string | null
  units: { id: number; name: string; factor: number }[]
}
export interface StockCountResponse {
  id: number; code: string; scopeType: StockCountScope; status: StockCountStatus; note: string | null
  locationId: number | null; categoryId: number | null
  createdBy: number; createdByName: string; createdAt: string; submittedAt: string | null
  approvedAt: string | null; approvedByName: string | null; lines: StockCountLineResponse[]
}
export interface CreateStockCountRequest {
  scopeType: StockCountScope; locationId: number | null; categoryId: number | null; note: string | null
}
export interface StockCountLineRequest {
  productId: number; locationId: number; countedQty: number | null; note: string | null
}
export interface StockCountDecision {
  lineId: number; reason: CountReason; adjustUnitCost: number | null; adjustExpiryDate: string | null
}
export async function searchStockCounts(status: StockCountStatus | undefined, page: number, signal?: AbortSignal): Promise<PagedResult<StockCountListItemResponse>> {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' })
  if (status) query.set('status', status)
  return (await request<PagedResult<StockCountListItemResponse>>(`/api/stock-counts?${query}`, { signal })).dataResponse
}
export async function getStockCount(id: number, signal?: AbortSignal): Promise<StockCountResponse> {
  return (await request<StockCountResponse>(`/api/stock-counts/${id}`, { signal })).dataResponse
}
export async function createStockCount(body: CreateStockCountRequest): Promise<StockCountResponse> {
  return (await request<StockCountResponse>('/api/stock-counts', { method: 'POST', body })).dataResponse
}
export async function saveStockCountLine(id: number, body: StockCountLineRequest): Promise<StockCountResponse> {
  return (await request<StockCountResponse>(`/api/stock-counts/${id}/lines`, { method: 'PUT', body })).dataResponse
}
export async function submitStockCount(id: number, skipUncounted: boolean): Promise<StockCountResponse> {
  return (await request<StockCountResponse>(`/api/stock-counts/${id}/submit`, { method: 'POST', body: { skipUncounted } })).dataResponse
}
export async function approveStockCount(id: number, lines: StockCountDecision[]): Promise<StockCountResponse> {
  return (await request<StockCountResponse>(`/api/stock-counts/${id}/approve`, { method: 'POST', body: { lines } })).dataResponse
}
export async function cancelStockCount(id: number): Promise<StockCountResponse> {
  return (await request<StockCountResponse>(`/api/stock-counts/${id}/cancel`, { method: 'POST' })).dataResponse
}

// Nhóm hàng cho phạm vi kiểm kê, cùng DTO Category của Catalog.
export async function getCountCategories(signal?: AbortSignal): Promise<{ id: number; name: string }[]> {
  return (await request<{ id: number; name: string }[]>('/api/categories', { signal })).dataResponse
}

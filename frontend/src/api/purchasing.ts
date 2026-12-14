import { request } from './client'
import type { PagedResult } from './types'

export type PurchaseStatus = 'ordered' | 'partial' | 'received' | 'cancelled'
export interface OrderInput {
  productId: number
  unitId: number
  factor: number
  qty: number
}
export interface OrderRequest {
  requestId: string
  supplierId: number
  note: string | null
  lines: OrderInput[]
}
export interface OrderSummary {
  id: number
  code: string
  supplierId: number
  supplierName: string
  createdAt: string
  status: PurchaseStatus
  lineCount: number
}
export interface OrderDetail extends OrderSummary {
  createdBy: number
  note: string | null
  hasSnapshot: boolean
  receivingBlockedReason?: string | null
  message: string | null
  lines: (OrderInput & {
    id: number
    lineNo: number
    productName: string
    unitName: string
    baseUnitName: string | null
    baseQty: number
    receivedQty: number
    receivedBaseQty: number | null
    remainderBaseQty: number | null
  })[]
}

const orderUrl = '/api/purchase-orders'
export async function listOrders(page: number, supplier: string, status: string, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(page) })
  if (supplier) params.set('supplierId', supplier)
  if (status) params.set('status', status)
  return (await request<PagedResult<OrderSummary>>(orderUrl + '?' + params, { signal })).dataResponse
}
export async function getOrder(id: number, signal: AbortSignal) {
  return (await request<OrderDetail>(orderUrl + '/' + id, { signal })).dataResponse
}
export async function lookupOrder(key: string, signal: AbortSignal) {
  return (await request<OrderDetail>(orderUrl + '/requests/' + encodeURIComponent(key), { signal })).dataResponse
}
export async function confirmOrder(body: OrderRequest) {
  return (await request<OrderDetail>(orderUrl, { method: 'POST', body })).dataResponse
}

export interface OrderSuggestion {
  productId: number
  productName: string
  supplierId: number | null
  supplierName: string | null
  supplierStatus: 'active' | 'missing' | 'inactive'
  minStock: number
  stock: string
  needsCount: boolean
  baseUnitName: string | null
  soldBaseQty: string
  dailyAverage: string
  daysLeft: string | null
  unitId: number | null
  unitName: string | null
  factor: number | null
  unitSource: 'default' | 'base' | 'missing'
  suggestedQty: string | null
  status: 'suggested' | 'not_needed' | 'missing_unit'
}

export interface OrderSuggestions {
  from: string
  to: string
  updatedAt: string
  coverDays: number
  page: number
  pageSize: number
  totalCount: number
  suggestedCount: number
  items: OrderSuggestion[]
}

export async function getOrderSuggestions(page: number, signal: AbortSignal) {
  const result = await request<OrderSuggestions>(`/api/purchase-orders/suggestions?page=${page}`, { signal })
  return result.dataResponse
}

// Application/DTO/Purchasing/GoodsReceiptModels.cs

export type GoodsReceiptStatus = 'draft' | 'completed' | 'cancelled'
export type ExpiryWarning = 'near_expiry' | 'expired'

// Một dòng trong danh sách phiếu nhập. total = null khi người xem bị ẩn giá nhập (BR-08).
export interface GoodsReceiptListItemResponse {
  id: number
  code: string
  supplierName: string | null
  locationName: string
  status: GoodsReceiptStatus
  total: number | null
  lineCount: number
  createdByName: string
  createdAt: string
  completedAt: string | null
}

// Một dòng phiếu nhập. baseUnitCost = giá vốn mỗi đơn vị cơ sở (BR-11). Ngày hạn dùng dạng "yyyy-mm-dd".
export interface ReceiptLineResponse {
  id: number
  lineNo: number
  productId: number
  productName: string
  trackExpiry: boolean
  unitId: number
  unitName: string
  factor: number
  qty: number
  baseQty: number
  unitPrice: number | null
  lineTotal: number | null
  baseUnitCost: number | null
  expiryDate: string | null
  lotNo: string | null
  lotId: number | null
  expiryWarning: ExpiryWarning | null
}

// Chi tiết phiếu nhập (SC-10). pricesHidden = true thì mọi giá/tiền là null (BR-08).
export interface ReceiptComparison {
  status: PurchaseStatus
  reviewVersion: string | null
  lines: {
    productId: number
    productName: string
    unitName: string
    baseUnitName: string
    factor: number
    orderedBaseQty: number
    receivedBaseQty: number
    receiptBaseQty: number
    projectedBaseQty: number
    shortageBaseQty: number
    excessBaseQty: number
  }[]
}

export interface GoodsReceiptResponse {
  purchaseOrderId: number | null
  purchaseOrderCode: string | null
  reconciliation: ReceiptComparison | null
  id: number
  code: string
  supplierId: number | null
  supplierName: string | null
  locationId: number
  locationName: string
  status: GoodsReceiptStatus
  total: number | null
  note: string | null
  createdBy: number
  createdByName: string
  createdAt: string
  completedByName: string | null
  completedAt: string | null
  cancelledByName: string | null
  cancelledAt: string | null
  cancelReason: string | null
  pricesHidden: boolean
  missingPriceLines: number
  lines: ReceiptLineResponse[]
}

export interface LastPurchasePriceResponse {
  unitId: number
  unitPrice: number
  receivedAt: string
  receiptCode: string
  supplierName: string | null
}

export interface GoodsReceiptSearchParams {
  status?: GoodsReceiptStatus
  page?: number
  pageSize?: number
}

// unitPrice null = chưa có giá (nhân viên bị ẩn giá); expiryDate bắt buộc nếu sản phẩm quản lý hạn dùng.
export interface ReceiptLineRequest {
  unitId: number
  qty: number
  unitPrice?: number | null
  expiryDate?: string | null
  lotNo?: string | null
}

export interface CreateGoodsReceiptRequest {
  purchaseOrderId?: number
  supplierId?: number | null
  locationId?: number | null
  note?: string | null
  lines?: ReceiptLineRequest[]
}

export interface UpdateGoodsReceiptRequest {
  supplierId: number | null
  locationId: number
  note: string | null
}

const base = '/api/goods-receipts'

export async function searchGoodsReceipts(params: GoodsReceiptSearchParams, signal?: AbortSignal): Promise<PagedResult<GoodsReceiptListItemResponse>> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.page) query.set('page', String(params.page))
  if (params.pageSize) query.set('pageSize', String(params.pageSize))
  const response = await request<PagedResult<GoodsReceiptListItemResponse>>(`${base}?${query.toString()}`, { signal })
  return response.dataResponse
}

export async function getGoodsReceipt(id: number, signal?: AbortSignal): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}`, { signal })
  return response.dataResponse
}

// Giá nhập lần trước của một đơn vị (UC-04 bước 3). 404 = chưa nhập lần nào; 403 = nhân viên bị ẩn giá.
export async function getLastPurchasePrice(unitId: number, signal?: AbortSignal): Promise<LastPurchasePriceResponse> {
  const response = await request<LastPurchasePriceResponse>(`${base}/last-price?unitId=${unitId}`, { signal })
  return response.dataResponse
}

export async function createGoodsReceipt(body: CreateGoodsReceiptRequest): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(base, { method: 'POST', body })
  return response.dataResponse
}

export async function updateGoodsReceipt(id: number, body: UpdateGoodsReceiptRequest): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}`, { method: 'PUT', body })
  return response.dataResponse
}

// Xóa phiếu nháp (chưa đổi tồn kho).
export async function deleteGoodsReceipt(id: number): Promise<void> {
  await request<GoodsReceiptResponse>(`${base}/${id}`, { method: 'DELETE' })
}

// Các thao tác trên dòng đều trả lại cả phiếu (tổng tiền, cảnh báo đã tính lại).
export async function addReceiptLine(id: number, body: ReceiptLineRequest): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}/lines`, { method: 'POST', body })
  return response.dataResponse
}

export async function updateReceiptLine(id: number, lineId: number, body: ReceiptLineRequest): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}/lines/${lineId}`, { method: 'PUT', body })
  return response.dataResponse
}

export async function deleteReceiptLine(id: number, lineId: number): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}/lines/${lineId}`, { method: 'DELETE' })
  return response.dataResponse
}

// Hoàn tất: tạo lô, ghi sổ kho. 409 khi còn cảnh báo hạn dùng chưa xác nhận hoặc còn dòng thiếu giá.
export async function openOrders(supplier: string, page: number, signal: AbortSignal) {
  const query = new URLSearchParams({ page: String(page) })
  if (supplier) query.set('supplierId', supplier)
  return (await request<PagedResult<OrderSummary>>(base + '/open-orders?' + query, { signal })).dataResponse
}

export async function linkReceipt(id: number, purchaseOrderId: number | null) {
  return (await request<GoodsReceiptResponse>(base + '/' + id + '/order', { method: 'PUT', body: { purchaseOrderId } })).dataResponse
}

export interface Completion {
  confirmExpiryWarning: boolean
  confirmOverage?: boolean
  reviewVersion?: string
}

export async function completeGoodsReceipt(id: number, body: Completion): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}/complete`, { method: 'POST', body })
  return response.dataResponse
}

// Chủ tiệm hủy phiếu đã hoàn tất bằng chứng từ đảo ngược (BR-03).
export async function cancelGoodsReceipt(id: number, reason: string): Promise<GoodsReceiptResponse> {
  const response = await request<GoodsReceiptResponse>(`${base}/${id}/cancel`, { method: 'POST', body: { reason } })
  return response.dataResponse
}

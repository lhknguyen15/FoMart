import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { SupplierResponse, LocationResponse, ProductResponse, ProductUnitResponse } from '../../api/catalog'
import { getProduct } from '../../api/catalog'
import { request } from '../../api/client'
import { normalizeBarcode } from '../../lib/barcode'

export interface Category { id: number; name: string; sortOrder: number; productCount: number; isActive: boolean }
export type Reference = SupplierResponse | LocationResponse | Category
export type Group = 'categories' | 'suppliers' | 'locations'
export const titles = { products: 'sản phẩm', categories: 'nhóm hàng', suppliers: 'nhà cung cấp', locations: 'vị trí' }
export const input = 'min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 font-normal focus:outline-brand-600'
export const primary = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-50'
export const secondary = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50'

export function useReferences<T extends Reference>(group: Group) {
  return useQuery({ queryKey: [group, 'admin'], queryFn: async ({ signal }) =>
    (await request<T[]>('/api/' + group + '?includeInactive=true', { signal })).dataResponse })
}

export function useRefreshCatalog() {
  const client = useQueryClient()
  return () => {
    for (const topic of ['products', 'categories', 'suppliers', 'locations', 'order-suppliers', 'order-suggestions', 'stock', 'reports', 'quick-buttons'])
      void client.invalidateQueries({ queryKey: [topic] })
  }
}

export function readUnit(form: FormData, unit?: ProductUnitResponse) {
  const barcode = normalizeBarcode(String(form.get('barcode') ?? ''))
  return {
    name: String(form.get('unitName')).trim(), barcode: barcode || null,
    factor: unit?.isBase || unit?.hasTransactions ? unit.factor : Number(form.get('factor') ?? 1),
    salePrice: Number(form.get('salePrice')), isDefaultPurchase: form.has('isDefaultPurchase'),
    isActive: !unit || unit.isBase || form.has('unitActive'),
  }
}

export async function saveProduct(form: FormData, current?: ProductResponse) {
  // The button layout has its own editor and can change while this form is open.
  const latest = current ? await getProduct(current.id) : undefined
  if (latest && current && (latest.status !== current.status || latest.updatedAt !== current.updatedAt))
    throw Error('Sản phẩm đã thay đổi. Mở lại sản phẩm để kiểm tra trước khi lưu.')
  const body = {
    name: String(form.get('name')).trim(), trackExpiry: form.has('trackExpiry'),
    minStock: Number(form.get('minStock')), minShelfStock: Number(form.get('minShelfStock')),
    categoryId: Number(form.get('categoryId')) || null, defaultSupplierId: Number(form.get('defaultSupplierId')) || null,
    ...(latest ? { status: form.get('status'), quickButtonOrder: latest.quickButtonOrder } :
      { units: [{ ...readUnit(form), isBase: true, factor: 1, isDefaultPurchase: true }] }),
  }
  return (await request<ProductResponse>(current ? '/api/products/' + current.id : '/api/products',
    { method: current ? 'PUT' : 'POST', body })).dataResponse
}

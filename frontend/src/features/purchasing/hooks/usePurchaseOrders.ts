import { useQuery } from '@tanstack/react-query'
import { create } from 'zustand'
import { searchSuppliers } from '../../../api/catalog'
import { listOrders, type OrderSuggestion } from '../../../api/purchasing'
import { useAuthStore } from '../../../stores/useAuthStore'

export const useSelection = create<{ items: OrderSuggestion[] }>(() => ({ items: [] }))
export function toggle(item: OrderSuggestion) {
  useSelection.setState(({ items }) => {
    const rest = items.filter(i => i.productId !== item.productId)
    if (rest.length !== items.length) return { items: rest }
    return { items: items.length < 100 ? [...items, item] : items }
  })
}

export const pendingKey = (owner: number) => 'fomart-order-' + owner
export function forget(owner: number) {
  try { sessionStorage.removeItem(pendingKey(owner)) } catch { /* Storage bị chặn */ }
}
useAuthStore.subscribe((state, old) => {
  const previous = old.session?.user
  if (previous && (previous.id !== state.session?.user.id || state.session.user.role !== 'owner')) {
    useSelection.setState({ items: [] })
    forget(previous.id)
  }
})

export function useSuppliers(owner: number) {
  return useQuery({ queryKey: ['order-suppliers', owner], queryFn: ({ signal }) => searchSuppliers(undefined, signal) })
}
export function useOrders(owner: number, page: number, supplier: string, status: string, enabled = true) {
  return useQuery({
    queryKey: ['orders', owner, page, supplier, status], enabled,
    queryFn: ({ signal }) => listOrders(page, supplier, status, signal),
  })
}

export const statuses = { ordered: 'Đã đặt', partial: 'Nhận một phần', received: 'Đã nhận đủ', cancelled: 'Đã hủy' }
export const action = 'inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-surface px-4 font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50'
export const primary = 'inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-4 font-bold text-white hover:bg-brand-700 disabled:opacity-50'
export const control = 'block min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2 font-normal text-ink aria-invalid:border-bad'
export const panel = 'divide-y divide-line rounded-xl border border-line bg-surface'
export const layout = 'mx-auto max-w-3xl space-y-4 tabular-nums [overflow-wrap:anywhere]'

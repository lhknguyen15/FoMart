import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { approveStockCount, cancelStockCount, createStockCount, getStockCount, getCountCategories, saveStockCountLine, searchStockCounts, submitStockCount,
  type CreateStockCountRequest, type StockCountDecision, type StockCountLineRequest, type StockCountResponse, type StockCountStatus } from '../../../api/inventory'
import { productKeys } from '../../catalog/hooks/useProducts'
import { stockKeys } from './useStock'

export const stockCountKeys = {
  all: ['stock-counts'] as const,
  lists: ['stock-counts', 'list'] as const,
  detail: (id: number) => ['stock-counts', 'detail', id] as const,
}

// Danh sách phiếu kiểm kê, tải tiếp từng trang.
export function useStockCountList(status?: StockCountStatus) {
  return useInfiniteQuery({ queryKey: [...stockCountKeys.lists, status], initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => searchStockCounts(status, pageParam, signal),
    getNextPageParam: (last) => last.page < last.totalPages ? last.page + 1 : undefined })
}

// Chi tiết không chứa tồn hệ thống khi đang đếm.
export function useStockCount(id: number) {
  return useQuery({ queryKey: stockCountKeys.detail(id), queryFn: ({ signal }) => getStockCount(id, signal), enabled: Number.isInteger(id) && id > 0 })
}

// Nhóm hàng dùng trong phạm vi kiểm kê.
export function useCountCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: ({ signal }) => getCountCategories(signal) })
}

function useApplyCount() {
  const client = useQueryClient()
  return async (count: StockCountResponse) => {
    client.setQueryData(stockCountKeys.detail(count.id), count)
    await client.invalidateQueries({ queryKey: stockCountKeys.lists })
    await client.invalidateQueries({ queryKey: ['reports'] })
    if (count.status === 'approved') await Promise.all([
      client.invalidateQueries({ queryKey: productKeys.all }), client.invalidateQueries({ queryKey: stockKeys.all }),
    ])
  }
}

// Các thao tác đều dùng mutation, không gọi API trong component.
export function useCreateStockCount() {
  const apply = useApplyCount()
  return useMutation({ mutationFn: (body: CreateStockCountRequest) => createStockCount(body), onSuccess: apply })
}
export function useSaveStockCountLine(id: number) {
  const apply = useApplyCount()
  return useMutation({ mutationFn: (body: StockCountLineRequest) => saveStockCountLine(id, body), onSuccess: apply })
}
export function useSubmitStockCount(id: number) {
  const apply = useApplyCount()
  return useMutation({ mutationFn: (skip: boolean) => submitStockCount(id, skip), onSuccess: apply })
}
export function useApproveStockCount(id: number) {
  const apply = useApplyCount()
  return useMutation({ mutationFn: (lines: StockCountDecision[]) => approveStockCount(id, lines), onSuccess: apply })
}
export function useCancelStockCount(id: number) {
  const apply = useApplyCount()
  return useMutation({ mutationFn: () => cancelStockCount(id), onSuccess: apply })
}

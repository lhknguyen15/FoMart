import { useQuery } from '@tanstack/react-query'
import { getOrderSuggestions } from '../../../api/purchasing'

export function useOrderSuggestions(ownerId: number, page: number) {
  return useQuery({
    queryKey: ['order-suggestions', ownerId, page],
    queryFn: ({ signal }) => getOrderSuggestions(page, signal),
  })
}

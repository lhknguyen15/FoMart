import { useState } from 'react'
import { ApiError } from '../../../api/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSettings, saveSettings, type StoreSettings } from '../../../api/store'
import { useAuthStore } from '../../../stores/useAuthStore'
import { storeKeys } from './useStore'

export function useStoreAdmin() {
  const user = useAuthStore(state => state.session?.user)
  const [denied, setDenied] = useState(false)
  const owner = user?.role === 'owner' && !denied
  const client = useQueryClient()
  // Keep the original version while the owner edits, even on window focus.
  const key = ['store-admin', user?.id] as const
  const settings = useQuery({
    queryKey: key, enabled: owner, queryFn: ({ signal }) => getSettings(signal),
    staleTime: Infinity, gcTime: 0, retry: false,
  })
  // Keep beneficiary details out of mutation history. Never repeat a write automatically.
  async function save(input: StoreSettings) {
    let result: StoreSettings
    try {
      result = await saveSettings(input)
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        setDenied(true)
        client.removeQueries({ queryKey: key })
      }
      throw error
    }
    if (useAuthStore.getState().session?.user.id !== user?.id) return
    client.setQueryData(key, result)
    window.dispatchEvent(new Event('fomart-policy-changed'))
    await Promise.all([storeKeys.all, ['stock'], ['reports'], ['order-suggestions'], ['goods-receipts'], ['disposals']]
      .map(queryKey => client.invalidateQueries({ queryKey })))
  }
  return { owner, settings, save }
}

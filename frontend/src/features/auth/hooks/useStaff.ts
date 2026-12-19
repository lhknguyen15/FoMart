import { useQuery, useQueryClient } from '@tanstack/react-query'
import { listStaff, saveStaff, type StaffCommand } from '../../../api/users'
import { useAuthStore } from '../../../stores/useAuthStore'

export function useStaff() {
  const user = useAuthStore(state => state.session?.user)
  const owner = user?.role === 'owner'
  const client = useQueryClient()
  const queryKey = ['staff', user?.id]
  const list = useQuery({
    queryKey, enabled: owner, queryFn: ({ signal }) => listStaff(signal),
    staleTime: 0, gcTime: 0,
  })

  // Do not put PIN values in the mutation cache or devtools.
  async function save(command: StaffCommand) {
    await saveStaff(command)
    await client.invalidateQueries({ queryKey })
  }
  return { owner, list, save }
}

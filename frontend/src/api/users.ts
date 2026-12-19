import { request } from './client'
import type { CurrentUserResponse } from './auth'

export interface Account extends CurrentUserResponse {
  isActive: boolean
  version: string
}

export type StaffCommand =
  | { action: 'create', name: string, phone: string, pin: string }
  | { action: 'manage' | 'lock' | 'unlock', user: Account, name: string }
  | { action: 'pin', user: Account, pin: string }

export async function listStaff(signal: AbortSignal) {
  const response = await request<Account[]>('/api/users?includeInactive=true', { signal })
  return response.dataResponse.filter(u => u.role === 'staff')
}

export async function saveStaff(command: StaffCommand) {
  if (command.action === 'create') {
    const { name, phone, pin } = command
    return request<Account>('/api/users', { method: 'POST', body: { name, phone, role: 'staff', pin } })
  }
  const { id, version } = command.user
  if (command.action === 'pin') {
    return request<Account>('/api/users/' + id + '/pin', { method: 'PUT', body: { pin: command.pin, version } })
  }
  return request<Account>('/api/users/' + id, {
    method: 'PUT', body: { name: command.name, isActive: command.action !== 'lock', version },
  })
}

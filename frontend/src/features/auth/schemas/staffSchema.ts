import { z } from 'zod'
import { pinSchema } from './loginSchema'
import type { StaffCommand } from '../../../api/users'

export type StaffFields = { name: string, phone: string, pin: string, confirm: string }

export function staffSchema(action: StaffCommand['action']) {
  const create = action === 'create'
  const secret = create || action === 'pin'
  return z.object({
    name: create || action === 'manage' ? z.string().trim().min(1, 'Nhập họ tên.').max(100, 'Tối đa 100 ký tự.') : z.string(),
    phone: create ? z.string().trim().min(8, 'Tối thiểu 8 ký tự.').max(15, 'Tối đa 15 ký tự.')
      .regex(/^\+?[0-9]+$/, 'Chỉ nhập chữ số và một dấu + ở đầu nếu cần.') : z.string(),
    pin: secret ? pinSchema : z.string(),
    confirm: z.string(),
  }).refine(data => !secret || data.pin === data.confirm, { path: ['confirm'], message: 'Hai mã PIN chưa khớp.' })
}

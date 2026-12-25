import { z } from 'zod'
import type { StoreSettings } from '../../../api/store'

const days = z.string().regex(/^[0-9]+$/, 'Nhập số ngày nguyên từ 1 đến 365.')
  .refine(s => Number(s) >= 1 && Number(s) <= 365, 'Chọn từ 1 đến 365 ngày.')

export const storeSettingsSchema = z.object({
  idleLockMinutes: z.string().regex(/^[0-9]+$/, 'Nhập số phút nguyên.')
    .refine(s => Number(s) >= 1 && Number(s) <= 480, 'Chọn từ 1 đến 480 phút.'),
  name: z.string().trim().min(1, 'Nhập tên cửa hàng.').max(150, 'Tối đa 150 ký tự.'),
  address: z.string().trim().max(300, 'Tối đa 300 ký tự.'),
  phone: z.string().trim().refine(s => !s || (s.length >= 8 && s.length <= 15 && /^\+?[0-9]+$/.test(s)),
    'Nhập 8–15 ký tự, chỉ gồm chữ số và dấu + ở đầu nếu cần.'),
  enabled: z.boolean(),
  sePayEnabled: z.boolean().optional(),
  bankBin: z.string().trim(),
  accountNo: z.string().trim(),
  accountName: z.string().trim(),
  expiryWarnDays: days,
  reorderCoverDays: days,
  staffCanSeeCost: z.boolean(),
}).superRefine((v, ctx) => {
  if (!v.enabled) return
  if (!/^[0-9]{6}$/.test(v.bankBin)) ctx.addIssue({ code: 'custom', path: ['bankBin'], message: 'BIN gồm 6 chữ số.' })
  if (!/^[0-9]{1,30}$/.test(v.accountNo)) ctx.addIssue({ code: 'custom', path: ['accountNo'], message: 'Nhập từ 1 đến 30 chữ số.' })
  if (!v.accountName || v.accountName.length > 100) ctx.addIssue({ code: 'custom', path: ['accountName'], message: 'Nhập tên người nhận từ 1 đến 100 ký tự.' })
})
export type StoreFields = z.infer<typeof storeSettingsSchema>

export function fieldsOf(store: StoreSettings): StoreFields {
  return {
    idleLockMinutes: String(store.idleLockMinutes ?? 15),
    sePayEnabled: store.sePayEnabled ?? false,
    name: store.name, address: store.address ?? '', phone: store.phone ?? '', enabled: !!store.payment,
    bankBin: store.payment?.bankBin ?? '', accountNo: store.payment?.accountNo ?? '',
    accountName: store.payment?.accountName ?? '', expiryWarnDays: String(store.expiryWarnDays),
    reorderCoverDays: String(store.reorderCoverDays), staffCanSeeCost: store.staffCanSeeCost,
  }
}

export function toSettings(form: StoreFields, version: string): StoreSettings {
  return {
    idleLockMinutes: Number(form.idleLockMinutes),
    name: form.name, address: form.address || null, phone: form.phone || null,
    payment: form.enabled ? { bankBin: form.bankBin, accountNo: form.accountNo, accountName: form.accountName } : null,
    expiryWarnDays: Number(form.expiryWarnDays), reorderCoverDays: Number(form.reorderCoverDays),
    staffCanSeeCost: form.staffCanSeeCost, version,
  }
}

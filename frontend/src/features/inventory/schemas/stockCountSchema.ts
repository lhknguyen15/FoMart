import { z } from 'zod'

// UC-09: NULL là chưa đếm; số 0 là kết quả đếm hợp lệ.
export const stockCountLineSchema = z.object({
  parts: z.array(z.object({ factor: z.number().int().positive(), qty: z.number().int().min(0, 'Số đếm không được âm.').max(1_000_000_000).nullable() })).min(1),
  note: z.string().max(300, 'Ghi chú tối đa 300 ký tự.'),
}).refine(v => v.parts.some(p => p.qty !== null), { path: ['parts'], message: 'Nhập số đếm hoặc nhập 0 nếu hết hàng.' })
  .refine(v => v.parts.reduce((sum, p) => sum + (p.qty ?? 0) * p.factor, 0) <= 1_000_000_000, { path: ['parts'], message: 'Tổng số đếm quá lớn.' })
export type StockCountLineValues = z.infer<typeof stockCountLineSchema>

export const createStockCountSchema = z.object({
  scopeType: z.enum(['location', 'category', 'suggested', 'full']),
  locationId: z.number().int().min(0), categoryId: z.number().int().min(0), note: z.string().max(500),
}).superRefine((v, context) => {
  if (v.scopeType === 'location' && !v.locationId) context.addIssue({ code: 'custom', path: ['locationId'], message: 'Chọn vị trí cần đếm.' })
  if (v.scopeType === 'category' && !v.categoryId) context.addIssue({ code: 'custom', path: ['categoryId'], message: 'Chọn nhóm hàng.' })
})
export type CreateStockCountValues = z.infer<typeof createStockCountSchema>

export const countDecisionSchema = z.object({ lines: z.array(z.object({
  lineId: z.number().int().positive(), reason: z.enum(['unrecorded_sale', 'loss', 'unknown', 'unrecorded_receipt', 'undelivered_sale', 'other']),
  adjustUnitCost: z.union([z.literal(''), z.number().min(0).max(9_999_999_999.9999)]), adjustExpiryDate: z.string(),
})) })
export type CountDecisionValues = z.infer<typeof countDecisionSchema>

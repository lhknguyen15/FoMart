import { z } from 'zod'
import { todayInVietnam } from '../../../lib/format'

const date = z.string().refine(value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const timestamp = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value && value >= '0001-01-01'
}, 'Chọn ngày hợp lệ.')

// Khớp giới hạn server: hai đầu bao gồm, tối đa 366 ngày, không sau hôm nay.
export const revenueSchema = z.object({ from: date, to: date }).superRefine((range, context) => {
  if (range.from > range.to) context.addIssue({ code: 'custom', path: ['to'], message: 'Đến ngày phải từ ngày bắt đầu trở đi.' })
  if (range.to > todayInVietnam()) context.addIssue({ code: 'custom', path: ['to'], message: 'Không chọn ngày sau hôm nay.' })
  if ((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000 >= 366)
    context.addIssue({ code: 'custom', path: ['to'], message: 'Mỗi lần xem tối đa 366 ngày.' })
})

export type RevenueRange = z.infer<typeof revenueSchema>

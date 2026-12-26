import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ReceiptReview } from '../src/offline/ReceiptReview'
import type { Receipt, Catalog } from '../src/offline/db'

afterEach(cleanup)

const row: Receipt = {
  id: 'receipt-number-123456', account: 'A', savedAt: 1000, total: 20000, attempts: 0, next: 0, verifyOnly: false,
  body: { id: 'receipt-number-123456', paymentMethod: 'cash', cashGiven: 50000,
    lines: [{ unitId: 4, qty: 2, expectedPrice: 9000, expectedFactor: 6 }, { name: 'Túi', qty: 1, unitPrice: 2000 }] },
}
const catalog: Catalog = { generatedAt: new Date().toISOString(), locationId: 1, items: [
  { unitId: 4, productId: 3, productName: 'Tên mới', unitName: 'Lốc', factor: 5, salePrice: 12000, barcode: null, trackExpiry: false },
] }

it('shows original labels, amounts and discrepancies without changing the queued request', async () => {
  const original = JSON.stringify(row.body)
  render(<ReceiptReview row={{ ...row, labels: ['Sữa · Lốc', 'Túi'] }} catalog={catalog} />)
  fireEvent.click(screen.getByText('Xem chi tiết'))
  await screen.findByText('Thu gọn')
  for (const label of [row.id, 'Sữa · Lốc', 'Túi', 'Giá danh mục 12.000đ', 'Quy đổi từ 6 thành 5', 'Tiền thối 30.000đ'])
    expect(screen.getByText(label)).toBeTruthy()
  expect(JSON.stringify(row.body)).toBe(original)
})

it('reads older receipts without guessing the original name or treating a lookup as cash received', async () => {
  render(<ReceiptReview row={{ ...row, verifyOnly: true }} />)
  fireEvent.click(screen.getByText('Xem chi tiết'))
  await screen.findByText('Thu gọn')
  expect(screen.getByText('Đơn vị #4')).toBeTruthy()
  expect(screen.queryByText(/Tiền thối/)).toBeNull()
  expect(screen.getByText(/Chỉ tra cứu/)).toBeTruthy()
})

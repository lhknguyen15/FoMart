import { useState } from 'react'
import { formatMoney, formatPaymentMethod } from '../lib/format'
import type { Catalog, Receipt } from './db'

export function ReceiptReview({ row, catalog }: { row: Receipt; catalog?: Catalog }) {
  const [open, setOpen] = useState(false)
  const { body, total, verifyOnly } = row
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="min-h-12 cursor-pointer py-3 font-semibold text-brand-700">
      {open ? 'Thu gọn' : 'Xem chi tiết'}
    </summary>
    {open && <div className="grid gap-2 break-words rounded-xl bg-surface p-3 text-sm">
      <p className="select-all break-all font-mono">{row.id}</p>
      <p>{formatPaymentMethod(body.paymentMethod)} · {formatMoney(total)}</p>
      {verifyOnly && <p>Chỉ tra cứu kết quả. Không lập lại hóa đơn.</p>}
      {!verifyOnly && body.cashGiven != null && <>
        <p>Khách đưa {formatMoney(body.cashGiven)}</p>
        <p>Tiền thối {formatMoney(body.cashGiven - total)}</p>
      </>}
      <ol className="divide-y divide-line">
        {body.lines.map((line, index) => {
          const price = line.expectedPrice ?? line.unitPrice
          const unit = line.unitId && catalog?.items.find(item => item.unitId === line.unitId)
          return <li key={index} className="py-2">
            <p className="font-semibold">{row.labels?.[index] ?? line.name ?? `Đơn vị #${line.unitId}`}</p>
            <p>{line.qty} × {price == null ? 'Chưa rõ giá' : `${formatMoney(price)} = ${formatMoney(price * line.qty)}`}</p>
            {catalog && line.unitId != null && !unit && <p>Không tìm thấy đơn vị trong danh mục trên máy.</p>}
            {unit && price !== unit.salePrice && <p className="font-semibold">Giá danh mục {formatMoney(unit.salePrice)}</p>}
            {unit && line.expectedFactor != null && line.expectedFactor !== unit.factor &&
              <p className="font-semibold">Quy đổi từ {line.expectedFactor} thành {unit.factor}</p>}
          </li>
        })}
      </ol>
      {row.issue && <p>Đối chiếu mã và số tiền với chủ tiệm. Thử lại sẽ giữ nguyên nội dung ban đầu.</p>}
    </div>}
  </details>
}

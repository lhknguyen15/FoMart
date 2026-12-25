import pdfMake from 'pdfmake/build/pdfmake'
import fonts from 'pdfmake/build/vfs_fonts'
import { searchProducts } from '../../api/catalog'
import { formatDate, formatMoney, todayInVietnam } from '../../lib/format'
import { useAuthStore } from '../../stores/useAuthStore'
import { pages } from '../report/workbook'

export async function downloadPriceList(signal: AbortSignal) {
  const session = useAuthStore.getState().session
  if (session?.user.role !== 'owner') return
  const rows = await pages(page => searchProducts({ status: 'active', page, pageSize: 100 }, signal), p => String(p.id))
  if (!rows.length) throw Error('Chưa có sản phẩm đang bán.')
  pdfMake.addVirtualFileSystem(fonts)
  const date = todayInVietnam()
  const pdf = pdfMake.createPdf({
    pageSize: 'A4', pageMargins: [36, 42, 36, 44],
    defaultStyle: { fontSize: 10, color: '#17211e' },
    footer: (n, total) => ({ text: n + ' / ' + total, alignment: 'right', margin: [0, 10, 36, 0] }),
    content: [
      { text: 'FoMart   /   Bảng giá bán lẻ', bold: true, fontSize: 20, color: '#0b5342' },
      { text: 'Đơn vị cơ sở   ·   ' + formatDate(date), margin: [0, 4, 0, 16] },
      { layout: 'lightHorizontalLines', table: { headerRows: 1, widths: ['*', 120, 66, 88],
        body: [
          ['Sản phẩm', 'Mã vạch', 'Đơn vị', 'Giá bán'].map(text => ({ text, bold: true, color: '#0f6b54' })),
          ...rows.map(p => [p.name, p.baseBarcode ?? '—', p.baseUnitName, formatMoney(p.baseSalePrice)]),
        ],
      } },
    ],
  })
  const blob = await pdf.getBlob()
  const current = useAuthStore.getState().session
  if (signal.aborted || current?.user.role !== 'owner' || current.user.id !== session.user.id || current.loginId !== session.loginId) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'FoMart-Bang-gia-' + date + '.pdf'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

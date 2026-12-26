import { useEffect, useRef, useState } from 'react'
import { useAuthStore } from '../../stores/useAuthStore'
import type { ExportData } from './workbook'

export function ExportExcel({ data }: { data: ExportData }) {
  const owner = useAuthStore(s => s.session?.user.role === 'owner')
  const controller = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => () => controller.current?.abort(), [])
  if (!owner) return null
  async function download() {
    if (busy) return
    const job = new AbortController()
    controller.current = job
    setBusy(true)
    setError(false)
    try {
      const { downloadExcel } = await import('./workbook')
      await downloadExcel(data, job.signal)
    } catch {
      if (!job.signal.aborted) setError(true)
    } finally { setBusy(false) }
  }
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={busy} onClick={() => void download()}
      className="min-h-12 rounded-xl border border-brand-600 bg-surface px-4 font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60">
      {busy ? 'Đang tạo tệp…' : data === 'catalog' ? 'Xuất toàn bộ danh mục Excel' : 'kind' in data ? 'Xuất thẻ kho Excel' : 'Xuất Excel'}
    </button>
    {error && <span role="alert" className="text-sm text-bad">Chưa xuất được tệp. Hãy làm mới dữ liệu rồi thử lại.</span>}
  </div>
}

import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { BankIcon, CalendarDotsIcon, StorefrontIcon, UsersIcon } from '@phosphor-icons/react'
import { ApiError } from '../../../api/types'
import type { StoreSettings } from '../../../api/store'
import { bankName } from '../../../lib/vietqr'
import { useStoreAdmin } from '../hooks/useStoreAdmin'
import { QuickButtonSettings } from '../../catalog/components/QuickButtonSettings'
import { fieldsOf, storeSettingsSchema, toSettings, type StoreFields } from '../schemas/storeSettingsSchema'

const secondary = 'min-h-12 rounded-xl border border-line bg-surface px-4 font-semibold hover:bg-paper'
const primary = 'min-h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-60'
const panel = 'grid min-w-0 gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5'
const title = 'flex items-center gap-2 text-lg font-bold'
const note = 'text-sm text-ink-muted'
const labels = {
  idleLockMinutes: 'Tự khóa sau (phút)',
  name: 'Tên cửa hàng', address: 'Địa chỉ', phone: 'Số điện thoại',
  bankBin: 'BIN ngân hàng', accountNo: 'Số tài khoản', accountName: 'Tên người nhận',
  expiryWarnDays: 'Số ngày cảnh báo', reorderCoverDays: 'Số ngày dự trữ',
}

function bankChanged(a: StoreSettings, b: StoreSettings) {
  return a.payment?.bankBin !== b.payment?.bankBin || a.payment?.accountNo !== b.payment?.accountNo ||
    a.payment?.accountName !== b.payment?.accountName
}

function Confirmation({ current, next, busy, cancel, confirm }: {
  current: StoreSettings, next: StoreSettings, busy: boolean, cancel: () => void, confirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    if (el.showModal) el.showModal()
    else el.setAttribute('open', '')
    el.querySelector('button')?.focus()
    return () => el.close?.()
  }, [])
  return <dialog ref={dialog} aria-labelledby="confirm-store" onCancel={e => {
    e.preventDefault()
    if (!busy) cancel()
  }} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(28rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/45">
    <div className="grid gap-4">
      <h2 id="confirm-store" className="text-xl font-bold">Kiểm tra trước khi lưu</h2>
      {bankChanged(current, next) && <>
        {next.payment ? <div className="grid gap-1 rounded-xl bg-paper p-3 wrap-anywhere">
          <p>{bankName(next.payment.bankBin)} · {next.payment.bankBin}</p>
          <strong className="text-lg tabular-nums">{next.payment.accountNo}</strong>
          <p>{next.payment.accountName}</p>
          <p className={note}>Đối chiếu với ngân hàng. FoMart không xác minh chủ tài khoản.</p>
        </div> : <p>Tắt VietQR sẽ xóa thông tin tài khoản nhận tiền của cửa hàng.</p>}
        <p className="rounded-xl bg-cream p-3 text-warn">Mã đang mở tại quầy khác không tự đổi. Yêu cầu các quầy đóng và mở lại mã, đối chiếu trước khi xác nhận tiền.</p>
      </>}
      {next.staffCanSeeCost && !current.staffCanSeeCost && <p>Nhân viên sẽ thấy giá nhập, giá lô và giá trị liên quan ở kho và xuất hủy.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={cancel} className={secondary}>Quay lại</button>
        <button type="button" disabled={busy} onClick={confirm} className={primary}>Xác nhận lưu</button>
      </div>
    </div>
  </dialog>
}

interface EditorProps {
  current: StoreSettings
  save: (data: StoreSettings) => Promise<void>
  reload: () => void
  saved: boolean
  clearNotice: () => void
}

function Editor({ current, save, reload, saved, clearNotice }: EditorProps) {
  const [pending, setPending] = useState<StoreSettings | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [blocked, setBlocked] = useState(false)
  const writing = useRef(false)
  const { control, register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<StoreFields>({
    resolver: zodResolver(storeSettingsSchema), defaultValues: fieldsOf(current),
  })
  const enabled = useWatch({ control, name: 'enabled' })
  const bin = useWatch({ control, name: 'bankBin' })
  const auto = useWatch({ control, name: 'sePayEnabled' })
  const ready = current.sePayReady && enabled && bin === '970436'
  const invalidOriginal = !storeSettingsSchema.safeParse(fieldsOf(current)).success

  async function persist(next: StoreSettings) {
    if (writing.current || blocked) return
    writing.current = true
    setBusy(true)
    setFailure('')
    try {
      await save(next)
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0
      if (error instanceof ApiError && error.message.includes('Tắt SePay')) setFailure(error.message)
      else if (status === 409) setFailure('Cấu hình đã thay đổi trên máy khác. Tải lại để xem bản mới nhất.')
      else if (status === 400) setFailure('Dữ liệu chưa hợp lệ. Kiểm tra lại các trường trước khi lưu.')
      else setFailure('Chưa xác nhận được kết quả. Tải lại để kiểm tra trước khi thử lại.')
      setBlocked(status !== 400)
    } finally {
      writing.current = false
      setBusy(false)
      setPending(null)
    }
  }
  function review(values: StoreFields) {
    const next = toSettings(values, current.version)
    if (current.sePayEnabled !== undefined) next.sePayEnabled = !!values.sePayEnabled
    if (bankChanged(current, next) || (next.staffCanSeeCost && !current.staffCanSeeCost)) setPending(next)
    else void persist(next)
  }
  function field(key: keyof typeof labels, numeric = false) {
    return <div className="grid min-w-0 gap-1.5">
      <label className="font-semibold" htmlFor={'store-' + key}>{labels[key]}</label>
      <input id={'store-' + key} type={key === 'phone' ? 'tel' : 'text'} inputMode={numeric ? 'numeric' : undefined}
        autoComplete="off" aria-invalid={!!errors[key]} aria-describedby={errors[key] ? key + '-error' : undefined}
        className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-paper px-3 tabular-nums aria-invalid:border-bad"
        {...register(key)} />
      {errors[key] && <p role="alert" className="text-sm text-bad" id={key + '-error'}>{errors[key].message}</p>}
    </div>
  }
  return <>
    <form noValidate onChange={clearNotice} onSubmit={event => void handleSubmit(review)(event)} className="grid gap-4">
      {invalidOriginal && <p role="alert" className="rounded-xl bg-cream p-3 text-warn">Kiểm tra lại tài khoản VietQR và các ngưỡng ngày. Sửa các giá trị cũ không hợp lệ hoặc tắt VietQR trước khi lưu.</p>}
      <fieldset disabled={busy} className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <section className={panel}>
          <h2 className={title}><StorefrontIcon aria-hidden="true" />Thông tin công khai</h2>
          <p className={note}>Tên, địa chỉ và số điện thoại có thể xem được trước khi đăng nhập.</p>
          {field('name')}{field('address')}{field('phone')}
        </section>
        <section className={panel}>
          <h2 className={title}><BankIcon aria-hidden="true" />Nhận chuyển khoản</h2>
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" className="size-5 accent-brand-600" {...register('enabled')} />Bật VietQR
          </label>
          {enabled ? <>{field('bankBin', true)}{field('accountNo', true)}{field('accountName')}</>
            : <p className={note}>Khi tắt, khách sẽ không thấy mã QR thanh toán.</p>}
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" className="size-5 accent-brand-600" {...register('sePayEnabled')} disabled={!ready && !auto} />
            Tự xác nhận chuyển khoản qua SePay
          </label>
          {!ready && <p className={note}>{!current.sePayReady ? 'Cần cấu hình khóa SePay trên máy chủ.' : 'Cần bật VietQR và chọn Vietcombank (970436).'}</p>}
          {!auto && <p className={note}>Khi tắt, hãy kiểm tra tiền về và xác nhận thủ công.</p>}
          <Link className="flex min-h-12 items-center font-bold text-brand-700 underline" to="/doi-soat">Đối soát chuyển khoản</Link>
        </section>
        <section className={panel}>
          <h2 className={title}><CalendarDotsIcon aria-hidden="true" />Hạn dùng và đặt hàng</h2>
          <div className="grid gap-4 sm:grid-cols-2">{field('expiryWarnDays', true)}{field('reorderCoverDays', true)}</div>
          <p className={note}>Nhập từ 1 đến 365 ngày. Lô còn dưới ngưỡng sẽ được cảnh báo. Gợi ý dự trữ dựa trên lượng bán trong 14 ngày.</p>
        </section>
        <section className={panel}>
          <h2 className={title}><UsersIcon aria-hidden="true" />Quyền nhân viên</h2>
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" className="size-5 shrink-0 accent-brand-600" {...register('staffCanSeeCost')} />Cho nhân viên xem giá nhập
          </label>
          <p className={note}>Áp dụng cho phiếu nhập, giá lô và giá trị liên quan ở kho và xuất hủy. Báo cáo lãi và giá vốn hóa đơn vẫn chỉ dành cho chủ tiệm.</p>
        </section>
        <section className={panel}>
          <h2 className={title}>Bảo mật</h2>
          {field('idleLockMinutes', true)}
          <p className={note}>Chọn từ 1 đến 480 phút không hoạt động. Áp dụng cho mọi người trong cửa hàng. Hệ thống cảnh báo trước 30 giây.</p>
        </section>
      </fieldset>
      {failure && <p role="alert" className="text-bad">{failure}</p>}
      {saved && <p role="status" className="font-semibold text-brand-700">Đã lưu thay đổi.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondary} disabled={busy} onClick={reload}>Tải lại</button>
        <button type="button" className={secondary} disabled={busy} onClick={() => { reset(); clearNotice() }}>Hủy thay đổi</button>
        <button type="submit" className={primary} disabled={!isDirty || blocked || busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
      </div>
    </form>
    {pending && <Confirmation current={current} next={pending} busy={busy} cancel={() => setPending(null)} confirm={() => void persist(pending)} />}
  </>
}

export function StoreSettingsPage() {
  const { owner, settings, save } = useStoreAdmin()
  const [saved, setSaved] = useState(false)
  if (!owner) return <p role="alert">Chỉ chủ tiệm được thay đổi cấu hình cửa hàng.</p>
  const reload = () => { setSaved(false); void settings.refetch() }
  return <section className="mx-auto grid max-w-5xl gap-5">
    <h1 className="text-2xl font-bold">Cửa hàng</h1>
    {settings.isFetching ? <p role="status">Đang tải cấu hình…</p>
      : settings.isError ? <div className="grid justify-items-start gap-3">
        <p role="alert" className="text-bad">Không tải được cấu hình cửa hàng.</p>
        <button className={secondary} onClick={reload}>Thử lại</button>
      </div> : settings.data && <Editor key={settings.data.version} current={settings.data} reload={reload}
        save={async input => { await save(input); setSaved(true) }} saved={saved} clearNotice={() => setSaved(false)} />}
    <QuickButtonSettings />
  </section>
}

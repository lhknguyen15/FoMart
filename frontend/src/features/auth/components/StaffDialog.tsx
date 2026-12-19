import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ApiError } from '../../../api/types'
import type { Account, StaffCommand } from '../../../api/users'
import { staffSchema, type StaffFields } from '../schemas/staffSchema'

type Action = StaffCommand['action']
const titles = { create: 'Thêm nhân viên', manage: 'Quản lý nhân viên', pin: 'Đặt lại PIN', lock: 'Khóa tài khoản', unlock: 'Mở khóa tài khoản' }
const submitLabels = { create: 'Tạo', manage: 'Lưu tên', pin: 'Xác nhận đặt lại PIN', lock: 'Xác nhận khóa', unlock: 'Xác nhận mở khóa' }
const secondary = 'min-h-12 rounded-xl border border-line px-4 font-semibold hover:bg-paper'
const fields = { name: 'Họ tên', phone: 'Số điện thoại', pin: 'PIN', confirm: 'Nhập lại PIN' }

interface Props {
  user: Account | null
  save: (command: StaffCommand) => Promise<void>
  close: (action?: Action) => void
}

export function StaffDialog({ user, save, close }: Props) {
  const [action, setAction] = useState<Action>(!user ? 'create' : user.isActive ? 'manage' : 'unlock')
  const dialog = useRef<HTMLDialogElement>(null)
  const submitting = useRef(false)
  const [blocked, setBlocked] = useState(false)
  const { register, handleSubmit, resetField, setError, formState: { errors, isSubmitting } } = useForm<StaffFields>({
    resolver: zodResolver(staffSchema(action)),
    defaultValues: { name: user?.name ?? '', phone: '', pin: '', confirm: '' },
  })

  useLayoutEffect(() => {
    const element = dialog.current!
    const trigger = document.activeElement
    if (element.showModal) element.showModal()
    else element.setAttribute('open', '')
    return () => {
      element.close?.()
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('input, [data-cancel]')?.focus()
  }, [action])

  const submit = async ({ name, phone, pin }: StaffFields) => {
    if (submitting.current || blocked) return
    submitting.current = true
    try {
      if (!user) await save({ action: 'create', name, phone, pin })
      else if (action === 'pin') await save({ action, user, pin })
      else if (action !== 'create') await save({ action, user, name: action === 'manage' ? name : user.name })
      close(action)
    } catch (error) {
      resetField('pin')
      resetField('confirm')
      if (error instanceof ApiError && error.status === 409) {
        if (!user) setError('phone', { message: 'Số điện thoại đã được sử dụng.' }, { shouldFocus: true })
        else {
          setBlocked(true)
          setError('root', { message: 'Tài khoản đã thay đổi. Hãy đóng và tải lại danh sách.' })
        }
      } else {
        setError('root', { message: error instanceof ApiError && error.status === 400
          ? error.message : 'Chưa xác nhận được kết quả. Hãy tải lại danh sách trước khi thử lại.' })
      }
    } finally { submitting.current = false }
  }

  const field = (key: keyof StaffFields) => {
    const secret = key === 'pin' || key === 'confirm'
    return <div className="grid gap-1.5">
      <label className="font-semibold" htmlFor={'staff-' + key}>{fields[key]}</label>
      <input id={'staff-' + key} type={secret ? 'password' : key === 'phone' ? 'tel' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'} inputMode={secret ? 'numeric' : undefined}
        maxLength={secret ? 6 : key === 'phone' ? 15 : 100}
        aria-invalid={!!errors[key]} aria-describedby={errors[key] ? key + '-error' : undefined}
        className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-paper px-3 aria-invalid:border-bad"
        {...register(key)} />
      {errors[key] && <p id={key + '-error'} className="text-sm text-bad" role="alert">{errors[key].message}</p>}
    </div>
  }

  return <dialog ref={dialog} aria-labelledby="staff-title" onCancel={event => {
    event.preventDefault()
    if (!isSubmitting) close()
  }} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(28rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/45">
    <h2 id="staff-title" className="text-xl font-bold">{titles[action]}</h2>
    {user && <p className="mt-1 wrap-anywhere text-ink-muted">{user.name} · {user.phone}</p>}
    <form onSubmit={event => void handleSubmit(submit)(event)} noValidate className="mt-5 grid gap-4">
      {(action === 'create' || action === 'manage') && field('name')}
      {action === 'create' && field('phone')}
      {(action === 'lock' || action === 'pin') && <p className="rounded-xl bg-cream p-3 text-warn">
        Nhân viên sẽ phải đăng nhập lại trên tất cả thiết bị.{action === 'lock' && ' Chỉ đăng nhập được sau khi mở khóa.'}
      </p>}
      {action === 'unlock' && <p>Nhân viên sẽ có thể đăng nhập lại bằng PIN hiện tại.</p>}
      {(action === 'pin' || action === 'create') && <>
        <p className="text-sm text-ink-muted">PIN gồm 4–6 chữ số, có thể bắt đầu bằng 0.</p>
        {field('pin')}{field('confirm')}
      </>}
      {errors.root && <p role="alert" className="text-bad">{errors.root.message}</p>}
      <div className="flex flex-wrap gap-2">
        <button data-cancel type="button" disabled={isSubmitting} className={secondary} onClick={() => close()}>Hủy</button>
        <button type="submit" disabled={isSubmitting || blocked}
          className={'min-h-12 flex-1 rounded-xl px-4 font-semibold text-white disabled:opacity-60 ' + (action === 'lock' ? 'bg-bad' : 'bg-brand-600')}>
          {submitLabels[action]}
        </button>
      </div>
      {action === 'manage' && <div className="grid gap-2 border-t border-line pt-4 sm:grid-cols-2">
        <button type="button" disabled={isSubmitting || blocked} className={secondary} onClick={() => setAction('pin')}>Đặt lại PIN</button>
        <button type="button" disabled={isSubmitting || blocked} className={secondary + ' text-bad'} onClick={() => setAction('lock')}>Khóa tài khoản</button>
      </div>}
    </form>
  </dialog>
}

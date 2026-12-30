import { useState } from 'react'
import { LockSimpleIcon, PlusIcon, UsersIcon } from '@phosphor-icons/react'
import type { Account } from '../../../api/users'
import { StaffDialog } from '../components/StaffDialog'
import { useStaff } from '../hooks/useStaff'
import { OwnerApprovals } from '../../../offline/OwnerApprovals'
import { foldVietnamese } from '../../../lib/search'

const messages = {
  create: 'Đã thêm nhân viên.', manage: 'Đã lưu tên.', pin: 'Đã đặt lại PIN.',
  lock: 'Đã khóa tài khoản.', unlock: 'Đã mở khóa tài khoản.',
}
const input = 'min-h-12 min-w-0 rounded-xl border border-line bg-surface px-3 focus-visible:outline-brand-600'

export function StaffPage() {
  const { owner, list, save } = useStaff()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [editing, setEditing] = useState<Account | null>()
  const [notice, setNotice] = useState('')
  if (!owner) return <p role="alert">Chỉ chủ tiệm được quản lý nhân viên.</p>

  const staff = list.data ?? []
  const active = staff.filter(person => person.isActive).length
  const keyword = foldVietnamese(search)
  const digits = keyword.replace(/[\s().-]/g, '')
  const rows = staff.filter(person =>
    (status === 'all' || person.isActive === (status === 'active')) &&
    (foldVietnamese(person.name).includes(keyword) || (digits !== '' && person.phone.includes(digits))))
  const open = (person: Account | null) => {
    setNotice('')
    setEditing(person)
  }
  return <section aria-labelledby="staff-heading" className="grid min-w-0 gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id="staff-heading" className="text-2xl font-bold">Nhân viên</h1>
        {list.isSuccess && <p className="mt-1 text-sm text-ink-muted">{active} hoạt động · {staff.length - active} đã khóa</p>}
      </div>
      <button type="button" className="flex min-h-12 items-center gap-2 rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
        onClick={() => open(null)}><PlusIcon weight="bold" aria-hidden="true" />Thêm nhân viên</button>
    </div>
    {notice && <p role="status" className="rounded-xl bg-brand-50 px-4 py-3 font-semibold text-brand-700">{notice}</p>}
    <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
      <input type="search" aria-label="Tìm tên hoặc số điện thoại" placeholder="Tìm tên hoặc số điện thoại"
        className={input} value={search} onChange={e => setSearch(e.target.value)} />
      <select aria-label="Trạng thái" className={input} value={status} onChange={e => setStatus(e.target.value)}>
        <option value="all">Tất cả trạng thái</option>
        <option value="active">Hoạt động</option>
        <option value="locked">Đã khóa</option>
      </select>
      <button type="button" className="min-h-12 px-3 font-semibold text-brand-700" disabled={list.isFetching}
        onClick={() => void list.refetch()}>{list.isError ? 'Thử lại' : 'Tải lại'}</button>
    </div>
    {list.isPending ? <p role="status">Đang tải nhân viên…</p>
      : list.isError ? <p role="alert" className="text-bad">Không tải được danh sách nhân viên. Hãy kiểm tra kết nối.</p>
      : rows.length === 0 ? <div className="grid justify-items-center gap-3 rounded-2xl border border-line bg-surface p-8 text-center">
        <UsersIcon aria-hidden="true" size={36} className="text-brand-600" />
        <p role="status">{staff.length ? 'Không tìm thấy nhân viên phù hợp.' : 'Chưa có nhân viên. Thêm nhân viên để bắt đầu đổi ca bằng PIN.'}</p>
      </div>
      : <div className="rounded-2xl border border-line bg-surface">
        <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_10rem_9rem_8rem] gap-x-3 border-b border-line p-4 text-sm font-semibold text-ink-muted md:grid">
          <span>Họ tên</span><span>Số điện thoại</span><span>Trạng thái</span><span className="text-center">Thao tác</span>
        </div>
        <ul aria-label="Danh sách nhân viên" className="divide-y divide-line">
        {rows.map(person => <li key={person.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 p-4 md:grid-cols-[minmax(0,1fr)_10rem_9rem_8rem]">
          <span className="font-semibold wrap-anywhere">{person.name}</span>
          <span className="col-start-1 row-start-2 text-ink-muted tabular-nums md:col-auto md:row-auto">{person.phone}</span>
          <span className={'col-start-1 inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold md:col-auto ' +
            (person.isActive ? 'bg-brand-50 text-brand-700' : 'bg-cream text-warn')}>
            {!person.isActive && <LockSimpleIcon aria-hidden="true" />}
            {person.isActive ? 'Hoạt động' : 'Đã khóa'}
          </span>
          <button type="button" className="col-start-2 row-span-3 row-start-1 min-h-12 rounded-xl border border-line px-3 font-semibold text-brand-700 hover:bg-brand-50 md:col-auto md:row-auto"
            aria-label={(person.isActive ? 'Quản lý ' : 'Mở khóa ') + person.name + ' ' + person.phone}
            onClick={() => open(person)}>{person.isActive ? 'Quản lý' : 'Mở khóa'}</button>
        </li>)}
        </ul>
      </div>}
    {list.isSuccess && <OwnerApprovals staff={staff} />}
    {editing !== undefined && <StaffDialog user={editing} save={save} close={action => {
      setEditing(undefined)
      if (action) {
        setNotice(messages[action])
        if (action === 'create') { setSearch(''); setStatus('all') }
      }
    }} />}
  </section>
}

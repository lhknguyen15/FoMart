import { ChartLineIcon, ChartBarIcon, ClipboardTextIcon, CalendarXIcon, PackageIcon, TrashIcon, ReceiptIcon, ShoppingCartIcon, WarehouseIcon, TruckIcon, UsersIcon, StorefrontIcon, type Icon } from '@phosphor-icons/react'
import { ClockIcon, ArrowsLeftRightIcon } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { UserRole } from '../api/auth'
import { useAuthStore } from '../stores/useAuthStore'

interface NavItem {
  to: string
  label: string
  Icon: Icon
  ownerOnly?: boolean // Tổng quan, Báo cáo, Cài đặt (giai đoạn 4): nhân viên không thấy
  sidebarOnly?: boolean // chỉ ở menu bên; trên điện thoại vào từ trang khác để hàng tab không tràn (DESIGN.md > Navigation)
}

// Các màn hình chính. Thêm Sản phẩm, Báo cáo... ở đây khi có.
const items: NavItem[] = [
  { to: '/bao-cao/ty-le-ghi-nhan', label: 'Tỷ lệ ghi nhận', Icon: ChartBarIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/tong-quan', label: 'Tổng quan', Icon: ChartBarIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/bao-cao/doanh-thu', label: 'Doanh thu', Icon: ChartLineIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/bao-cao/lai-gop', label: 'Lãi gộp', Icon: ChartBarIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/bao-cao/ban-chay', label: 'Bán chạy', Icon: ChartBarIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/bao-cao/ton-lau', label: 'Tồn lâu', Icon: WarehouseIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/bao-cao/gia-tri-ton', label: 'Giá trị tồn', Icon: WarehouseIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/bao-cao/ton-that', label: 'Tổn thất', Icon: ChartBarIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/', label: 'Bán hàng', Icon: ShoppingCartIcon },
  { to: '/hoa-don', label: 'Hóa đơn', Icon: ReceiptIcon },
  { to: '/nhap-hang', label: 'Nhập hàng', Icon: PackageIcon },
  { to: '/dat-hang/goi-y', label: 'Gợi ý đặt hàng', Icon: TruckIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/ton-kho', label: 'Tồn kho', Icon: WarehouseIcon },
  { to: '/danh-muc', label: 'Danh mục', Icon: PackageIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/ca-ban', label: 'Ca bán', Icon: ClockIcon, sidebarOnly: true },
  { to: '/chuyen-kho', label: 'Chuyển kho', Icon: ArrowsLeftRightIcon, sidebarOnly: true },
  { to: '/han-dung', label: 'Hạn dùng', Icon: CalendarXIcon, sidebarOnly: true },
  { to: '/xuat-huy', label: 'Xuất hủy', Icon: TrashIcon, sidebarOnly: true },
  { to: '/kiem-ke', label: 'Kiểm kê', Icon: ClipboardTextIcon, sidebarOnly: true },
  { to: '/cai-dat/nhan-vien', label: 'Nhân viên', Icon: UsersIcon, ownerOnly: true, sidebarOnly: true },
  { to: '/cai-dat/cua-hang', label: 'Cửa hàng', Icon: StorefrontIcon, ownerOnly: true, sidebarOnly: true },
]

const visibleFor = (role: UserRole | undefined) => items.filter((item) => !item.ownerOnly || role === 'owner')

// Menu màn hình chính (DESIGN.md > Navigation): "tabs" là hàng tab dưới thanh đầu trang (< 1024px),
// "sidebar" là danh sách dọc trong menu bên (≥ 1024px). Mục đang mở có một điểm vàng mái hiên.
export function AppNav({ variant, canTransfer = false }: { variant: 'tabs' | 'sidebar', canTransfer?: boolean }) {
  const role = useAuthStore((state) => state.session?.user.role)
  const visible = visibleFor(role).filter(item => item.to !== '/chuyen-kho' || canTransfer)
  const nav = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    const active = nav.current?.querySelector('a[aria-current="page"]')
    if (!active) return
    const reveal = () => active.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    reveal()
    window.addEventListener('resize', reveal)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal)
    observer?.observe(active)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', reveal)
    }
  }, [pathname, canTransfer])

  if (variant === 'tabs') {
    return (
      <nav aria-label="Màn hình chính" className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 scrollbar-none">
        {visible.filter((item) => !item.sidebarOnly).map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className="flex min-h-11 shrink-0 items-center gap-1.5 border-b-4 border-transparent px-1 font-semibold max-[375px]:text-sm min-[420px]:px-2.5 sm:px-3 text-brand-50 aria-[current=page]:border-accent aria-[current=page]:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <Icon size="1.25em" weight="bold" aria-hidden="true" className="hidden sm:block" />
            {label}
          </NavLink>
        ))}
      </nav>
    )
  }

  return (
    // 1024-1279px: thanh icon (tên hiện khi rê chuột, trình đọc màn hình vẫn đọc tên). Từ 1280px: icon + tên.
    <nav ref={nav} aria-label="Màn hình chính" className="flex flex-col gap-1 px-3 py-2 [&>a]:scroll-my-2">
      {visible.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          title={label}
          className="group flex min-h-12 items-center justify-center gap-3 rounded-lg px-3 font-semibold text-brand-50 hover:bg-brand-700/60 aria-[current=page]:bg-brand-700 aria-[current=page]:text-white focus-visible:outline-2 focus-visible:outline-white xl:justify-start"
        >
          <Icon size="1.375rem" weight="bold" aria-hidden="true" />
          <span className="sr-only xl:not-sr-only xl:flex-1">{label}</span>
          <span aria-hidden="true" className="hidden size-2 rounded-full bg-accent opacity-0 group-aria-[current=page]:opacity-100 xl:block" />
        </NavLink>
      ))}
    </nav>
  )
}

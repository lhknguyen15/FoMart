import { createBrowserRouter } from 'react-router'
import { LoginPage } from '../features/auth/pages/LoginPage'
import { SalePage } from '../features/sales/pages/SalePage'
import { AppLayout } from './AppLayout'
import { NotFoundPage } from './NotFoundPage'
import { RequireAuth } from './RequireAuth'

// Bảng route của ứng dụng. Mỗi route trỏ tới một <ChủĐề>Page trong features/<mảng>/pages.
// Mọi trang trong AppLayout đều cần đăng nhập (RequireAuth); /dang-nhap đứng riêng.
export const router = createBrowserRouter([
  { path: '/dang-nhap', element: <LoginPage /> },
  {
    path: '/',
    hydrateFallbackElement: <p role="status" className="bg-paper p-6 text-ink-muted">Đang mở trang…</p>,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: 'danh-muc', lazy: async () => ({ Component: (await import('../features/catalog/pages/CatalogPage')).CatalogPage }) },
      { path: 'chuyen-kho', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockTransferPage')).StockTransferPage }) },
      { path: 'cai-dat/cua-hang', lazy: async () => ({ Component: (await import('../features/store/pages/StoreSettingsPage')).StoreSettingsPage }) },
      { path: 'cai-dat/nhan-vien', lazy: async () => ({ Component: (await import('../features/auth/pages/StaffPage')).StaffPage }) },
      { path: 'dat-hang', lazy: async () => ({ Component: (await import('../features/purchasing/pages/PurchaseOrdersPage')).PurchaseOrdersPage }) },
      { path: 'dat-hang/tao', lazy: async () => ({ Component: (await import('../features/purchasing/pages/CreatePurchaseOrderPage')).CreatePurchaseOrderPage }) },
      { path: 'dat-hang/:id', lazy: async () => ({ Component: (await import('../features/purchasing/pages/PurchaseOrderPage')).PurchaseOrderPage }) },
      { path: 'dat-hang/goi-y', lazy: async () => ({ Component: (await import('../features/purchasing/pages/OrderSuggestionsPage')).OrderSuggestionsPage }) },
      { path: 'bao-cao/ban-chay', lazy: async () => ({ Component: (await import('../features/report/pages/BestSellersPage')).BestSellersPage }) },
      { path: 'bao-cao/ton-lau', lazy: async () => ({ Component: (await import('../features/report/pages/SlowMovingPage')).SlowMovingPage }) },
      { path: 'bao-cao/gia-tri-ton', lazy: async () => ({ Component: (await import('../features/report/pages/InventoryValuePage')).InventoryValuePage }) },
      { path: 'bao-cao/ton-that', lazy: async () => ({ Component: (await import('../features/report/pages/LossPage')).LossPage }) },
      { path: 'bao-cao/ty-le-ghi-nhan', lazy: async () => ({ Component: (await import('../features/report/pages/RecordingRatePage')).RecordingRatePage }) },
      { path: 'bao-cao/lai-gop', lazy: async () => ({ Component: (await import('../features/report/pages/GrossProfitPage')).GrossProfitPage }) },
      { path: 'bao-cao/doanh-thu', lazy: async () => ({ Component: (await import('../features/report/pages/RevenuePage')).RevenuePage }) },
      { path: 'tong-quan', lazy: async () => ({ Component: (await import('../features/report/pages/OverviewPage')).OverviewPage }) },
      { index: true, element: <SalePage /> },
      { path: 'ca-ban', lazy: async () => ({ Component: (await import('../features/sales/pages/ShiftPage')).ShiftPage }) },
      { path: 'doi-soat', lazy: async () => ({ Component: (await import('../features/sales/pages/PaymentPage')).PaymentPage }) },
      { path: 'hoa-don', lazy: async () => ({ Component: (await import('../features/sales/pages/SaleListPage')).SaleListPage }) },
      { path: 'hoa-don/:id', lazy: async () => ({ Component: (await import('../features/sales/pages/SaleDetailPage')).SaleDetailPage }) },
      { path: 'ton-kho', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockListPage')).StockListPage }) },
      { path: 'ton-kho/:productId', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockDetailPage')).StockDetailPage }) },
      { path: 'kiem-ke', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockCountListPage')).StockCountListPage }) },
      { path: 'kiem-ke/moi', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockCountCreatePage')).StockCountCreatePage }) },
      { path: 'kiem-ke/:id', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockCountDetailPage')).StockCountDetailPage }) },
      { path: 'xuat-huy', lazy: async () => ({ Component: (await import('../features/inventory/pages/DisposalListPage')).DisposalListPage }) },
      { path: 'xuat-huy/moi', lazy: async () => ({ Component: (await import('../features/inventory/pages/DisposalCreatePage')).DisposalCreatePage }) },
      { path: 'xuat-huy/:id', lazy: async () => ({ Component: (await import('../features/inventory/pages/DisposalDetailPage')).DisposalDetailPage }) },
      { path: 'han-dung', lazy: async () => ({ Component: (await import('../features/inventory/pages/StockExpiryPage')).StockExpiryPage }) },
      // Nhập hàng tải lười theo route: màn hình bán hàng (mở nhiều nhất) không phải tải phần này.
      { path: 'nhap-hang', lazy: async () => ({ Component: (await import('../features/purchasing/pages/ReceiptListPage')).ReceiptListPage }) },
      { path: 'nhap-hang/:id', lazy: async () => ({ Component: (await import('../features/purchasing/pages/ReceiptPage')).ReceiptPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

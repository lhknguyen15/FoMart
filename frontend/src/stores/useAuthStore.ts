import { create } from 'zustand'
import { v4 } from 'uuid'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AuthResponse, CurrentUserResponse, UserRole } from '../api/auth'

// Phiên đăng nhập trên máy này + danh sách người đã đăng nhập trên máy (để đổi ca bằng PIN).
// Lưu ở localStorage để F5 hay mở lại app không phải đăng nhập lại.
// Lưu ý: refresh token nằm trong localStorage, nên app không được chạy mã HTML/JS lạ (XSS).

export type LoginMethod = 'password' | 'pin'

export interface Session {
  loginId?: string
  accessToken: string
  accessTokenExpiresAt: string
  refreshToken: string
  user: CurrentUserResponse
}

// Người từng đăng nhập trên máy: chạm tên rồi nhập PIN (hoặc mật khẩu) thay vì gõ lại số điện thoại.
export interface KnownUser {
  id: number
  name: string
  phone: string
  role: UserRole
  method: LoginMethod
}

interface AuthState {
  session: Session | null
  knownUsers: KnownUser[]
  // Đăng nhập thành công: lưu phiên, đưa người này lên đầu danh sách trên máy.
  signIn: (auth: AuthResponse, method: LoginMethod) => void
  // Refresh thành công: thay cặp token, giữ nguyên người dùng.
  replaceTokens: (auth: AuthResponse) => void
  // Đăng xuất / phiên hết hạn: bỏ phiên, vẫn nhớ người dùng để lần sau chạm tên.
  signOut: () => void
  // Bỏ một người khỏi danh sách trên máy này.
  forgetUser: (id: number) => void
}

const MAX_KNOWN_USERS = 8

function toSession(auth: AuthResponse, loginId: string | undefined): Session {
  return {
    loginId,
    accessToken: auth.accessToken,
    accessTokenExpiresAt: auth.accessTokenExpiresAt,
    refreshToken: auth.refreshToken,
    user: auth.user,
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      knownUsers: [],
      signIn: (auth, method) =>
        set((state) => ({
          session: toSession(auth, v4()),
          knownUsers: [
            { id: auth.user.id, name: auth.user.name, phone: auth.user.phone, role: auth.user.role, method },
            ...state.knownUsers.filter((u) => u.id !== auth.user.id),
          ].slice(0, MAX_KNOWN_USERS),
        })),
      replaceTokens: (auth) => set((state) => (state.session ? { session: toSession(auth, state.session.loginId) } : state)),
      signOut: () => set({ session: null }),
      forgetUser: (id) => set((state) => ({ knownUsers: state.knownUsers.filter((u) => u.id !== id) })),
    }),
    {
      name: 'fomart-auth',
      version: 1,
      storage: createJSONStorage(() => ({
        getItem: name => localStorage.getItem(name),
        removeItem: name => localStorage.removeItem(name),
        setItem: (name, value) => { if (!syncing) localStorage.setItem(name, value) },
      })),
      merge: (persisted, current) => {
        const state = persisted as Partial<AuthState> | undefined
        const session = state?.session
        return { ...current, knownUsers: state?.knownUsers ?? [],
          session: session ? { ...session, loginId: session.loginId ?? session.user.id + '-' + session.accessTokenExpiresAt } : null }
      },
      partialize: (state) => ({ session: state.session, knownUsers: state.knownUsers }),
    },
  ),
)

// Áp dụng thay đổi từ tab khác mà không ghi ngược phiên đã cũ vào localStorage.
let syncing = false
export function syncSession() {
  const original = useAuthStore.getState().session
  if (!original?.loginId) return
  const raw = localStorage.getItem('fomart-auth')
  const other: Session | null = raw && JSON.parse(raw).state?.session
  syncing = true
  try {
    if (!other || other.loginId !== original.loginId && (other.loginId || other.refreshToken !== original.refreshToken)) {
      useAuthStore.getState().signOut()
    } else if (other.refreshToken !== original.refreshToken) useAuthStore.setState({ session: other })
  } finally { syncing = false }
}

window.addEventListener('storage', event => {
  if (event.key === 'fomart-auth' || event.key === null) syncSession()
})

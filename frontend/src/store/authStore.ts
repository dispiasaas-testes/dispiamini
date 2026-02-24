import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '@/types';

// ============================================
// Store de Autenticação - Zustand
// ============================================

interface AuthState {
  // State
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  
  // Actions
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  login: (user: User, token: string) => void;
  logout: () => void;
  setLoading: (loading: boolean) => void;
  
  // Getters
  hasRole: (roles: UserRole[]) => boolean;
  isSuperAdmin: () => boolean;
  isLicenseOwner: () => boolean;
  isOperator: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      // State inicial
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: true,
      
      // Actions
      setUser: (user) => set({ user, isAuthenticated: !!user }),
      
      setToken: (token) => set({ token }),
      
      login: (user, token) => set({
        user,
        token,
        isAuthenticated: true,
        isLoading: false,
      }),
      
      logout: () => set({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      }),
      
      setLoading: (loading) => set({ isLoading: loading }),
      
      // Getters
      hasRole: (roles) => {
        const { user } = get();
        if (!user) return false;
        return roles.includes(user.role);
      },
      
      isSuperAdmin: () => {
        const { user } = get();
        return user?.role === UserRole.SUPER_ADMIN;
      },
      
      isLicenseOwner: () => {
        const { user } = get();
        return user?.role === UserRole.LICENSE_OWNER;
      },
      
      isOperator: () => {
        const { user } = get();
        return user?.role === UserRole.USER_OPERATOR;
      },
    }),
    {
      name: 'dispia-auth-storage',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

export default useAuthStore;

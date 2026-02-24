'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { authApi } from '@/lib/api';
import { UserRole } from '@/types';

// ============================================
// Hook de Autenticação
// ============================================

export function useAuth() {
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading, login, logout, setLoading } = useAuthStore();

  // Verificar token ao montar
  useEffect(() => {
    const verifyAuth = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await authApi.verifyToken(token);
        
        if (response.data.success && response.data.data?.user) {
          login(response.data.data.user, token);
        } else {
          logout();
        }
      } catch (error) {
        logout();
      } finally {
        setLoading(false);
      }
    };

    verifyAuth();
  }, [token, login, logout, setLoading]);

  // Logout
  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch (error) {
      // Ignorar erro
    } finally {
      logout();
      router.push('/login');
    }
  };

  // Verificar permissões
  const hasRole = (roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  const isSuperAdmin = () => user?.role === UserRole.SUPER_ADMIN;
  const isLicenseOwner = () => user?.role === UserRole.LICENSE_OWNER;
  const isOperator = () => user?.role === UserRole.USER_OPERATOR;

  return {
    user,
    token,
    isAuthenticated,
    isLoading,
    logout: handleLogout,
    hasRole,
    isSuperAdmin,
    isLicenseOwner,
    isOperator,
  };
}

// Hook para proteger rotas
export function useRequireAuth(allowedRoles?: UserRole[]) {
  const router = useRouter();
  const { isAuthenticated, isLoading, user, hasRole } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push('/login');
      } else if (allowedRoles && !hasRole(allowedRoles)) {
        router.push('/dashboard');
      }
    }
  }, [isAuthenticated, isLoading, router, allowedRoles, hasRole]);

  return { isLoading, user, isAuthenticated };
}

export default useAuth;

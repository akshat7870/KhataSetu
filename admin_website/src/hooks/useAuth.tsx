import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchAuthenticatedUser, loginWithCredentials, logoutCurrentSession } from '../api/authApi';
import {
  clearStoredAuthToken,
  getStoredAuthToken,
  registerUnauthorizedHandler,
  setStoredAuthToken,
} from '../api/client';
import type { LoginCredentials, NavigationMenuItem, User, UserRole } from '../types';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<User>;
  logout: () => Promise<void>;
  hasRole: (allowedRoles: UserRole[]) => boolean;
  hasPermission: (permissionKey: string) => boolean;
  updateCurrentUserState: (updatedUser: User) => void;
  visibleMenuItems: NavigationMenuItem[];
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ALL_NAVIGATION_ITEMS: NavigationMenuItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/dashboard',
    roles: ['admin', 'staff', 'ca'],
  },
  {
    key: 'billing',
    label: 'POS Billing',
    path: '/billing',
    roles: ['admin', 'staff'],
  },
  {
    key: 'inventory',
    label: 'Products & Inventory',
    path: '/inventory',
    roles: ['admin', 'staff'],
    requiredPermission: 'products.view',
  },
  {
    key: 'ca_reports',
    label: 'CA & GST Reports',
    path: '/ca-reports',
    roles: ['admin', 'ca'],
  },
  {
    key: 'staff',
    label: 'Staff & Roles',
    path: '/staff',
    roles: ['admin'],
  },
  {
    key: 'profile',
    label: 'My Profile',
    path: '/profile',
    roles: ['admin', 'staff', 'ca'],
  },
];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    if (window.location.pathname !== '/login') {
      window.location.replace('/login');
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(handleUnauthorized);

    const existingToken = getStoredAuthToken();
    if (!existingToken) {
      setIsLoading(false);
      return;
    }

    fetchAuthenticatedUser()
      .then((authenticatedUser) => {
        setUser(authenticatedUser);
      })
      .catch(() => {
        clearStoredAuthToken();
        setUser(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [handleUnauthorized]);

  const login = useCallback(async (credentials: LoginCredentials): Promise<User> => {
    const loginResponse = await loginWithCredentials(credentials);
    setStoredAuthToken(loginResponse.token);
    setUser(loginResponse.user);

    return loginResponse.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutCurrentSession();
    } finally {
      clearStoredAuthToken();
      setUser(null);
    }
  }, []);

  const hasRole = useCallback(
    (allowedRoles: UserRole[]): boolean => {
      if (!user) {
        return false;
      }

      return allowedRoles.includes(user.role);
    },
    [user]
  );

  const hasPermission = useCallback(
    (permissionKey: string): boolean => {
      if (!user) {
        return false;
      }

      if (user.role === 'admin') {
        return true;
      }

      return (user.permissions ?? []).includes(permissionKey);
    },
    [user]
  );

  const visibleMenuItems = useMemo(() => {
    if (!user) {
      return [];
    }

    return ALL_NAVIGATION_ITEMS.filter((menuItem) => {
      if (!menuItem.roles.includes(user.role)) {
        return false;
      }

      if (menuItem.requiredPermission && !hasPermission(menuItem.requiredPermission)) {
        return false;
      }

      return true;
    });
  }, [user, hasPermission]);

  const updateCurrentUserState = useCallback((updatedUser: User) => {
    setUser(updatedUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      logout,
      hasRole,
      hasPermission,
      updateCurrentUserState,
      visibleMenuItems,
    }),
    [user, isLoading, login, logout, hasRole, hasPermission, updateCurrentUserState, visibleMenuItems]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }

  return context;
}

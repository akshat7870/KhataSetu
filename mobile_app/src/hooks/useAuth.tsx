import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { notifyWithCustomAlert } from './useDialog';
import {
  fetchAuthenticatedUser,
  loginWithCredentials,
  logoutCurrentSession,
} from '../api/authApi';
import {
  clearStoredAuthToken,
  getStoredAuthToken,
  registerUnauthorizedHandler,
  setStoredAuthToken,
} from '../api/client';
import { listPendingBills } from '../database/offlineDatabase';
import type { User, UserRole } from '../types';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<boolean>;
  hasRole: (allowedRoles: UserRole[]) => boolean;
  hasPermission: (permissionKey: string) => boolean;
  refreshUserProfile: () => Promise<void>;
  updateCurrentUserState: (updatedUser: User) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const handleUnauthorized = useCallback(() => {
    setUser(null);
  }, []);

  const refreshUserProfile = useCallback(async () => {
    const storedToken = await getStoredAuthToken();
    if (!storedToken) {
      return;
    }

    try {
      const freshUser = await fetchAuthenticatedUser();
      setUser(freshUser);
    } catch {
      // Offline or transient failures keep the cached user session intact.
      // 401 responses are handled by the Axios interceptor (revoked token / deactivated user).
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(handleUnauthorized);

    (async () => {
      try {
        const storedToken = await getStoredAuthToken();
        if (!storedToken) {
          return;
        }

        const authenticatedUser = await fetchAuthenticatedUser();
        setUser(authenticatedUser);
      } catch {
        await clearStoredAuthToken();
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [handleUnauthorized]);

  // Refresh latest role and permissions whenever the app returns to the foreground.
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void refreshUserProfile();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [refreshUserProfile]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const loginResponse = await loginWithCredentials(email, password);
    await setStoredAuthToken(loginResponse.token);
    setUser(loginResponse.user);

    return loginResponse.user;
  }, []);

  const logout = useCallback(async (): Promise<boolean> => {
    if (user) {
      const pendingBills = await listPendingBills(user.company_id);

      if (pendingBills.length > 0) {
        notifyWithCustomAlert({
          title: 'Logout Blocked',
          message: `You have ${pendingBills.length} unsynced offline bill(s). Please connect to the internet and sync all pending bills before signing out.`,
          variant: 'warning',
        });
        return false;
      }
    }

    try {
      await logoutCurrentSession();
    } catch {
      // Clear local session even if the network request fails when queue is empty.
    } finally {
      await clearStoredAuthToken();
      setUser(null);
    }

    return true;
  }, [user]);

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
      refreshUserProfile,
      updateCurrentUserState,
    }),
    [user, isLoading, login, logout, hasRole, hasPermission, refreshUserProfile, updateCurrentUserState]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }

  return context;
}

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, setApiOrganizationHeader } from '../../lib/api';
import {
  isDesktopApp,
  markNetworkOffline,
  prefetchOfflineData,
  saveOfflineCredential,
  verifyOfflineCredential,
} from '../../lib/offlineSync';
import type { OrganizationCode, UserSession } from '../../types/common';

interface LoginResponse {
  requiresTwoFactor: boolean;
  tempToken?: string;
  session?: UserSession;
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  login: (
    email: string,
    password: string,
    organizationCode: OrganizationCode,
  ) => Promise<LoginResponse>;
  verifyTwoFactor: (tempToken: string, code: string) => Promise<void>;
  switchOrganization: (code: OrganizationCode) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const OFFLINE_SESSION_KEY = 'plataforma_holding_offline_session';

function saveOfflineSession(session: UserSession | null): void {
  try {
    if (session) {
      window.localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(OFFLINE_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readOfflineSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(OFFLINE_SESSION_KEY);
    return raw ? (JSON.parse(raw) as UserSession) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback(
    (session: UserSession | null) => {
      setUser(session);
      setApiOrganizationHeader(session ? session.activeOrganization.code : null);
      if (session) {
        saveOfflineSession(session);
        void prefetchOfflineData(session.activeOrganization.code, session.isHoldingAdmin);
      } else {
        queryClient.clear();
      }
    },
    [queryClient],
  );

  const refreshSession = useCallback(async () => {
    const desktop = isDesktopApp();
    if (!desktop && typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = readOfflineSession();
      if (cached) {
        applySession(cached);
        setLoading(false);
        return;
      }
    }

    try {
      const session = await apiFetch<UserSession>('/auth/me');
      applySession(session);
    } catch {
      try {
        const refreshed = await apiFetch<{ session: UserSession }>('/auth/refresh', {
          method: 'POST',
        });
        applySession(refreshed.session);
      } catch {
        const cached =
          !desktop && typeof navigator !== 'undefined' && !navigator.onLine
            ? readOfflineSession()
            : null;
        applySession(cached);
      }
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (
      email: string,
      password: string,
      organizationCode: OrganizationCode,
    ): Promise<LoginResponse> => {
      const desktop = isDesktopApp();
      const attemptOffline = async (): Promise<LoginResponse> => {
        markNetworkOffline();
        const check = await verifyOfflineCredential(email, password, organizationCode);
        if (check.status === 'OK') {
          queryClient.clear();
          applySession(check.session);
          return { requiresTwoFactor: false, session: check.session };
        }
        if (check.status === 'INVALID') {
          throw new ApiError('Palavra-passe incorrecta (verificação offline).', 401);
        }
        throw new ApiError(
          'Sem ligação à internet. Faça o primeiro login com internet neste dispositivo para activar o acesso offline.',
          503,
        );
      };

      if (!desktop && typeof navigator !== 'undefined' && !navigator.onLine) {
        return attemptOffline();
      }

      try {
        const result = await apiFetch<LoginResponse>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, organizationCode }),
        });

        if (!result.requiresTwoFactor && result.session) {
          queryClient.clear();
          await saveOfflineCredential(email, password, organizationCode, result.session);
          applySession(result.session);
        }
        return result;
      } catch (err) {
        if (
          !desktop &&
          (err instanceof TypeError ||
            (err instanceof ApiError && (err.status === 502 || err.status === 503 || err.status === 504)))
        ) {
          return attemptOffline();
        }
        throw err;
      }
    },
    [applySession, queryClient],
  );

  const verifyTwoFactor = useCallback(
    async (tempToken: string, code: string): Promise<void> => {
      const result = await apiFetch<{ session: UserSession }>('/auth/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ tempToken, code }),
      });
      queryClient.clear();
      applySession(result.session);
    },
    [applySession, queryClient],
  );

  const switchOrganization = useCallback(
    async (code: OrganizationCode): Promise<void> => {
      setApiOrganizationHeader(code);
      const updated = await apiFetch<UserSession>('/auth/me');
      applySession(updated);
    },
    [applySession],
  );

  const logout = useCallback(async (): Promise<void> => {
    saveOfflineSession(null);
    try {
      await apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' });
    } finally {
      applySession(null);
    }
  }, [applySession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        verifyTwoFactor,
        switchOrganization,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}

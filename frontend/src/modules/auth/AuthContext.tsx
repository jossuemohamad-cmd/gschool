import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, setApiOrganizationHeader } from '../../lib/api';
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

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback(
    (session: UserSession | null) => {
      setUser(session);
      setApiOrganizationHeader(session ? session.activeOrganization.code : null);
      if (!session) {
        queryClient.clear();
      }
    },
    [queryClient],
  );

  const refreshSession = useCallback(async () => {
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
        applySession(null);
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
      const result = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, organizationCode }),
      });

      if (!result.requiresTwoFactor && result.session) {
        queryClient.clear();
        applySession(result.session);
      }
      return result;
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

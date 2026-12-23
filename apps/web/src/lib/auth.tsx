import type { AuthOrganization, AuthResponse, AuthUser } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, registerSessionListener, setAccessToken } from './api';

interface AuthState {
  status: 'loading' | 'authenticated' | 'anonymous';
  user: AuthUser | null;
  organization: AuthOrganization | null;
}

interface AuthContextValue extends AuthState {
  /** Stores a session returned by login/register. */
  signIn: (session: AuthResponse) => void;
  signOut: () => Promise<void>;
  updateSession: (patch: { user?: AuthUser; organization?: AuthOrganization }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    user: null,
    organization: null,
  });

  const apply = useCallback((session: AuthResponse | null) => {
    setAccessToken(session?.accessToken ?? null);
    setState(
      session
        ? { status: 'authenticated', user: session.user, organization: session.organization }
        : { status: 'anonymous', user: null, organization: null },
    );
  }, []);

  useEffect(() => {
    registerSessionListener((session) => {
      if (session) apply(session);
      else {
        apply(null);
        queryClient.clear();
      }
    });
    // Restore the session from the httpOnly refresh cookie.
    void refreshSession().then(apply);
  }, [apply, queryClient]);

  // Renew the access token shortly before it expires while the tab is open.
  useEffect(() => {
    if (state.status !== 'authenticated') return;
    const id = window.setInterval(
      () => {
        void refreshSession().then((s) => s && apply(s));
      },
      12 * 60 * 1000,
    );
    return () => window.clearInterval(id);
  }, [state.status, apply]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signIn: (session) => {
        queryClient.clear();
        apply(session);
      },
      signOut: async () => {
        try {
          await api('/auth/logout', { method: 'POST', noRefresh: true });
        } catch {
          /* ignore: the local session is cleared anyway */
        }
        apply(null);
        queryClient.clear();
      },
      updateSession: (patch) =>
        setState((s) => ({
          ...s,
          user: patch.user ?? s.user,
          organization: patch.organization ?? s.organization,
        })),
    }),
    [state, apply, queryClient],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de AuthProvider');
  return ctx;
}

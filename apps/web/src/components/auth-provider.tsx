'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { clearSession, getSession, setSession, type Session, type SessionUser } from '@/lib/session';

/** FR-02: log out after 15 minutes without activity. */
const IDLE_MS = 15 * 60 * 1000;
/** While active, renew the 15-minute token at most every 3 minutes. */
const REFRESH_EVERY_MS = 3 * 60 * 1000;
const CHECK_EVERY_MS = 15 * 1000;

interface LoginResponse extends Session {
  expiresIn: number;
}

interface AuthContextValue {
  user: SessionUser | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<SessionUser>;
  logout: (reason?: 'idle' | 'expired') => Promise<void>;
  markPasswordChanged: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const lastActivity = useRef(Date.now());
  const lastRefresh = useRef(Date.now());

  useEffect(() => {
    setUser(getSession()?.user ?? null);
    setReady(true);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    setSession({ accessToken: res.accessToken, user: res.user });
    lastActivity.current = lastRefresh.current = Date.now();
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(
    async (reason?: 'idle' | 'expired') => {
      if (getSession()) await api('/auth/logout', { method: 'POST' }).catch(() => undefined); // best effort (audit)
      clearSession();
      setUser(null);
      router.replace(reason ? `/login?reason=${reason}` : '/login');
    },
    [router],
  );

  const markPasswordChanged = useCallback(() => {
    const s = getSession();
    if (!s) return;
    const next = { ...s, user: { ...s.user, mustChangePassword: false } };
    setSession(next);
    setUser(next.user);
  }, []);

  // Idle tracking + sliding token refresh (FR-02)
  useEffect(() => {
    if (!user) return;
    const onActivity = () => {
      lastActivity.current = Date.now();
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const timer = window.setInterval(async () => {
      const now = Date.now();
      if (now - lastActivity.current >= IDLE_MS) {
        void logout('idle');
      } else if (lastActivity.current > lastRefresh.current && now - lastRefresh.current >= REFRESH_EVERY_MS) {
        try {
          const res = await api<LoginResponse>('/auth/refresh', { method: 'POST' });
          setSession({ accessToken: res.accessToken, user: res.user });
          lastRefresh.current = Date.now();
        } catch {
          /* a 401 is handled centrally by api() */
        }
      }
    }, CHECK_EVERY_MS);

    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
      window.clearInterval(timer);
    };
  }, [user, logout]);

  return <AuthContext.Provider value={{ user, ready, login, logout, markPasswordChanged }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

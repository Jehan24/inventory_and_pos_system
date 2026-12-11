import type { Role } from './roles';

export interface SessionUser {
  id: number;
  username: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
}

export interface Session {
  accessToken: string;
  user: SessionUser;
}

const KEY = 'pos.session';
let memory: Session | null = null;

/** Token lives in memory + sessionStorage (cleared when the tab closes; survives page refresh). */
export function getSession(): Session | null {
  if (memory) return memory;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    memory = raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    memory = null;
  }
  return memory;
}

export function setSession(session: Session): void {
  memory = session;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable: keep in memory only */
  }
}

export function clearSession(): void {
  memory = null;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

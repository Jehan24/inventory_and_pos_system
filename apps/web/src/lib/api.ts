import { clearSession, getSession } from './session';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Fetch wrapper: adds the JWT, parses the SRS error format, redirects to /login on an expired session. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getSession()?.accessToken;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    if (res.status === 401 && token && !path.startsWith('/auth/login') && typeof window !== 'undefined') {
      clearSession();
      window.location.href = '/login?reason=expired';
    }
    throw new ApiError(res.status, body?.error.code ?? 'ERROR', body?.error.message ?? res.statusText, body?.error.details);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Human-readable text for any error, including field-level validation details from the API. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (Array.isArray(e.details) && e.details.length > 0) {
      return e.details.map((d: { message?: string }) => d.message).filter(Boolean).join('. ');
    }
    return e.message;
  }
  return 'Cannot reach the server. Please try again.';
}

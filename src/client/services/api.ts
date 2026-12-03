import type { ApiResponse } from '../../shared/contracts/index.ts';
import { useAuthStore } from '../store/authStore.ts';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const { refreshToken, setTokens, setUser, clearSession } = useAuthStore.getState();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearSession();
          return null;
        }
        const json = (await res.json()) as ApiResponse<{
          accessToken: string;
          refreshToken: string;
          user: ReturnType<typeof useAuthStore.getState>['user'];
        }>;
        if (!json.success) {
          clearSession();
          return null;
        }
        setTokens(json.data.accessToken, json.data.refreshToken);
        if (json.data.user) {
          setUser(json.data.user);
        }
        return json.data.accessToken;
      } catch {
        clearSession();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const state = useAuthStore.getState();

  const buildHeaders = (token: string | null): HeadersInit => {
    const merged: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(headers as Record<string, string> | undefined),
    };
    if (auth && token) {
      merged.Authorization = `Bearer ${token}`;
    }
    return merged;
  };

  let response = await fetch(`/api/v1${path}`, {
    ...rest,
    headers: buildHeaders(state.accessToken),
  });

  if (response.status === 401 && auth && state.refreshToken) {
    const nextToken = await attemptTokenRefresh();
    if (nextToken) {
      response = await fetch(`/api/v1${path}`, {
        ...rest,
        headers: buildHeaders(nextToken),
      });
    }
  }

  let payload: ApiResponse<T>;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError(
      'Réponse invalide du serveur.',
      'INVALID_SERVER_RESPONSE',
      response.status
    );
  }

  if (!response.ok || !payload.success) {
    const err = !payload.success ? payload.error : undefined;
    throw new ApiClientError(
      err?.message || 'Une erreur est survenue lors de la requête.',
      err?.code || 'REQUEST_FAILED',
      response.status
    );
  }

  return payload.data;
}

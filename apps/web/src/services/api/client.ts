import type { ApiErrorResponse, ApiResponse } from '@skillswap/shared';

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL =
  (configuredApiBaseUrl ? configuredApiBaseUrl.replace(/\/+$/, '') : '') ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export interface ApiResult<T> {
  data: T | null;
  error: string | null;
  status: number;
  retryAfterMs?: number;
}

let refreshPromise: Promise<boolean> | null = null;

export function notifySessionExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('peerlume:session-expired'));
  }
}

export async function tryRefreshToken(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResult<T>> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const buildFetchInit = (): RequestInit => ({
    credentials: 'include',
    headers: {
      ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options?.headers,
    },
    ...options,
  });

  try {
    let response = await fetch(url, buildFetchInit());

    if (
      response.status === 401 &&
      !endpoint.includes('/auth/login') &&
      !endpoint.includes('/auth/refresh') &&
      !endpoint.includes('/auth/register') &&
      !endpoint.includes('/auth/logout')
    ) {
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        response = await fetch(url, buildFetchInit());
      } else if (!endpoint.includes('/auth/me')) {
        notifySessionExpired();
      }
    }

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const body = isJson ? ((await response.json()) as unknown) : null;

    if (!response.ok) {
      const errorBody = body as ApiErrorResponse | null;
      const errorMessage =
        errorBody?.error?.message ||
        `Request failed with status ${response.status} (${response.statusText})`;

      let retryAfterMs: number | undefined;
      if (response.status === 429) {
        const retryHeader = response.headers.get('Retry-After');
        if (retryHeader) {
          const seconds = Number(retryHeader);
          if (Number.isFinite(seconds) && seconds >= 0) {
            retryAfterMs = Math.round(seconds * 1000);
          } else {
            const parsedDate = Date.parse(retryHeader);
            if (!Number.isNaN(parsedDate)) {
              retryAfterMs = Math.max(0, parsedDate - Date.now());
            }
          }
        }
      }

      return {
        data: null,
        error: errorMessage,
        status: response.status,
        ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      };
    }

    const successBody = body as ApiResponse<T> | null;
    return {
      data: successBody ? successBody.data : null,
      error: null,
      status: response.status,
    };
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { data: null, error: 'Request cancelled', status: 0 };
    }
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error. Please check your connection.',
      status: 0,
    };
  }
}

export async function apiDownloadBlob(endpoint: string, fallbackError: string): Promise<Blob> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  let res = await fetch(url, { credentials: 'include' });
  if (res.status === 401) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      res = await fetch(url, { credentials: 'include' });
    } else {
      notifySessionExpired();
    }
  }
  if (!res.ok) throw new Error(fallbackError);
  return res.blob();
}

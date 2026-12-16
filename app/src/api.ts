// Talks to the Wordhoard server.
//
// On the web the app is served by the server itself, so requests go to the
// same origin. The Android app has the server's address built in (VITE_API_URL,
// set from deploy/server-url.txt). Players never see or change it.

const TOKEN_KEY = 'wl.token';
// Builds before this one could store a typed-in server address; forget it.
try {
  localStorage.removeItem('wl.server');
} catch {
  // Storage unavailable.
}

export function isNativeApp(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

export function serverUrl(): string {
  return (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
}

/** Whether daily boards, friends and groups can work: false only in an app built before the server existed. */
export function onlineAvailable(): boolean {
  return !isNativeApp() || !!serverUrl();
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(serverUrl() + '/api' + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON: leave data empty.
  }
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/')) onUnauthorized?.();
    const msg = (data as { error?: string } | null)?.error ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const get = <T>(path: string) => api<T>('GET', path);
export const post = <T>(path: string, body?: unknown) => api<T>('POST', path, body ?? {});
export const patch = <T>(path: string, body?: unknown) => api<T>('PATCH', path, body ?? {});
export const del = <T>(path: string) => api<T>('DELETE', path);

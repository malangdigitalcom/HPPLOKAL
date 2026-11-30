import { auth } from './firebase';
import { handleFirestoreApiRequest } from './firestoreService';
import { handleStaticFallbackRequest } from './staticFallbackStore';

export interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  message?: string;
  data?: T;
  user?: T;
  users?: T;
  valid?: boolean;
  source?: 'firestore' | 'backend' | 'static';
}

const BYPASS_FIRESTORE_ROUTES = new Set([
  '/api/auth/demo-users',
  '/api/auth/login',
  '/api/auth/custom-login',
  '/api/auth/register',
  '/api/auth/password-login',
  '/api/auth/admin-status',
  '/api/auth/admin-claim',
  '/api/auth/admin-login',
  '/api/po/verify',
]);

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const path = url.split('?')[0];

  // Wait for Firebase Auth state restoration before checking currentUser
  await auth.authStateReady();

  if (auth.currentUser && !BYPASS_FIRESTORE_ROUTES.has(path)) {
    const fsRes = (await handleFirestoreApiRequest(url, options)) as ApiResponse<T>;
    return { ...fsRes, source: 'firestore' };
  }

  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'LokalHPP');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
    });

    const contentType = res.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');

    if (!isJson || res.status === 404 || res.status === 405) {
      const staticRes = (await handleStaticFallbackRequest(url, options)) as ApiResponse<T>;
      return { ...staticRes, source: 'static' };
    }

    const parsed = (await res.json()) as Record<string, unknown>;
    return {
      ok: res.ok && parsed.ok !== false,
      status: res.status,
      message: typeof parsed.message === 'string' ? parsed.message : undefined,
      data: parsed.data as T | undefined,
      user: parsed.user as T | undefined,
      users: parsed.users as T | undefined,
      valid: typeof parsed.valid === 'boolean' ? parsed.valid : undefined,
      source: 'backend',
    };
  } catch {
    const staticRes = (await handleStaticFallbackRequest(url, options)) as ApiResponse<T>;
    return { ...staticRes, source: 'static' };
  }
}

import { handleStaticFallbackRequest } from './staticFallbackStore';

export interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  message?: string;
  data?: T;
  user?: T;
  users?: T;
  valid?: boolean;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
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

    // When deployed to static CDN hosts (e.g., Netlify), /api/* returns 404 or HTML fallback.
    if (!isJson || res.status === 404 || res.status === 405) {
      return (await handleStaticFallbackRequest(url, options)) as ApiResponse<T>;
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
    };
  } catch {
    return (await handleStaticFallbackRequest(url, options)) as ApiResponse<T>;
  }
}

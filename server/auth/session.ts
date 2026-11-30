import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { Role, User } from '../../shared/types';
import { findUserById } from '../store/mock-db';

export const SESSION_COOKIE_NAME = 'lokalhpp_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const globalForSecret = globalThis as unknown as {
  __lokalHppSessionSecret?: string;
};

function getSessionSecretKey(): string {
  const envKey = process.env.SESSION_SECRET_KEY?.trim();
  if (envKey && envKey.length >= 32) {
    return envKey;
  }
  if (!globalForSecret.__lokalHppSessionSecret) {
    globalForSecret.__lokalHppSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSecret.__lokalHppSessionSecret;
}

export interface SessionPayload {
  userId: string;
  role: Role;
  exp: number;
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getSessionSecretKey())
    .update(encodedPayload)
    .digest('hex');
}

export function createSessionToken(user: Pick<User, 'id' | 'role'>): string {
  const payload: SessionPayload = {
    userId: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature || !/^[0-9a-f]+$/i.test(signature)) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const sigBuf = Buffer.from(signature, 'hex');
  const expectedBuf = Buffer.from(expectedSignature, 'hex');

  if (sigBuf.length !== expectedBuf.length || sigBuf.length === 0) {
    return null;
  }

  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;

    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'supplier' && parsed.role !== 'umkm') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return {
      userId: parsed.userId,
      role: parsed.role,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) {
    return cookies;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function getSessionFromRequest(req: Request): Promise<User | null> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  const payload = verifySessionToken(rawToken);
  if (!payload) {
    return null;
  }
  const user = await findUserById(payload.userId);
  if (!user || user.role !== payload.role) {
    return null;
  }
  return user;
}

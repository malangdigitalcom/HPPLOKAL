import type { NextFunction, Request, Response } from 'express';
import { recordSecurityViolation } from './log';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function findDangerousKey(value: unknown, depth = 0): string | null {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findDangerousKey(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (DANGEROUS_KEYS.has(key) || key.startsWith('$')) {
      return key;
    }
    const found = findDangerousKey(record[key], depth + 1);
    if (found) return found;
  }

  return null;
}

export function rejectDangerousKeys(req: Request, res: Response, next: NextFunction): void {
  const badBodyKey = findDangerousKey(req.body);
  const badQueryKey = findDangerousKey(req.query);
  const badKey = badBodyKey ?? badQueryKey;

  if (badKey) {
    recordSecurityViolation({
      userId: req.authUser?.id ?? 'anonim',
      role: req.authUser?.role ?? 'anonim',
      aksi: `${req.method} ${req.originalUrl}`,
      alasan: `Deteksi key berbahaya pada payload/query (${badKey})`,
      httpStatus: 400,
    });
    res.status(400).json({
      ok: false,
      status: 400,
      message: 'Permintaan ditolak karena mengandung format kunci payload yang tidak diizinkan.',
    });
    return;
  }

  next();
}

export function isValidResourceId(id: string): boolean {
  return typeof id === 'string' && VALID_ID_REGEX.test(id);
}

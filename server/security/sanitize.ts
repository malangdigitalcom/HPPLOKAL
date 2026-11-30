import type { NextFunction, Request, Response } from 'express';
import { recordSecurityViolation } from './log';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
// eslint-disable-next-line no-control-regex
const UNSAFE_CONTROL_CHAR_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

interface InspectionIssue {
  reason: string;
}

function inspectPayload(value: unknown, depth = 0): InspectionIssue | null {
  if (depth > 8) {
    return { reason: 'Kedalaman struktur JSON melebihi batas aman (maksimal 8 tingkat)' };
  }

  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'string') {
    if (UNSAFE_CONTROL_CHAR_REGEX.test(value)) {
      return { reason: 'Deteksi karakter kontrol / null byte berbahaya pada input teks' };
    }
    return null;
  }

  if (typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    if (value.length > 200) {
      return { reason: 'Jumlah elemen array melebihi batas aman permintaan' };
    }
    for (const item of value) {
      const issue = inspectPayload(item, depth + 1);
      if (issue) return issue;
    }
    return null;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length > 100) {
    return { reason: 'Jumlah properti objek melebihi batas aman permintaan' };
  }

  for (const key of keys) {
    if (DANGEROUS_KEYS.has(key) || key.startsWith('$') || UNSAFE_CONTROL_CHAR_REGEX.test(key)) {
      return { reason: `Deteksi key berbahaya pada payload/query (${key})` };
    }
    const issue = inspectPayload(record[key], depth + 1);
    if (issue) return issue;
  }

  return null;
}

export function rejectDangerousKeys(req: Request, res: Response, next: NextFunction): void {
  if (req.originalUrl.length > 2048 || UNSAFE_CONTROL_CHAR_REGEX.test(req.originalUrl)) {
    recordSecurityViolation({
      userId: req.authUser?.id ?? 'anonim',
      role: req.authUser?.role ?? 'anonim',
      aksi: `${req.method} ${req.path}`,
      alasan: 'URL atau panjang query melebihi batas aman',
      httpStatus: 400,
    });
    res.status(400).json({
      ok: false,
      status: 400,
      message: 'Format URL atau parameter permintaan tidak valid.',
    });
    return;
  }

  // HTTP Parameter Pollution guard: reject duplicate query keys (arrays)
  if (req.query && typeof req.query === 'object') {
    for (const [k, v] of Object.entries(req.query)) {
      if (Array.isArray(v)) {
        recordSecurityViolation({
          userId: req.authUser?.id ?? 'anonim',
          role: req.authUser?.role ?? 'anonim',
          aksi: `${req.method} ${req.path}`,
          alasan: `Deteksi HTTP Parameter Pollution pada query (${k})`,
          httpStatus: 400,
        });
        res.status(400).json({
          ok: false,
          status: 400,
          message: 'Parameter query ganda tidak diizinkan.',
        });
        return;
      }
    }
  }

  const bodyIssue = inspectPayload(req.body);
  const queryIssue = inspectPayload(req.query);
  const issue = bodyIssue ?? queryIssue;

  if (issue) {
    recordSecurityViolation({
      userId: req.authUser?.id ?? 'anonim',
      role: req.authUser?.role ?? 'anonim',
      aksi: `${req.method} ${req.originalUrl.slice(0, 120)}`,
      alasan: issue.reason,
      httpStatus: 400,
    });
    res.status(400).json({
      ok: false,
      status: 400,
      message: 'Permintaan ditolak karena mengandung struktur atau karakter yang tidak diizinkan.',
    });
    return;
  }

  next();
}

export function enforceJsonContentType(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') {
    next();
    return;
  }

  const contentType = req.headers['content-type'];
  const contentLength = Number(req.headers['content-length'] ?? '0');
  const hasTransferEncoding = Boolean(req.headers['transfer-encoding']);
  const hasBody = (Number.isFinite(contentLength) && contentLength > 0) || hasTransferEncoding;

  if ((hasBody || contentType) && (!contentType || !contentType.toLowerCase().includes('application/json'))) {
    recordSecurityViolation({
      userId: req.authUser?.id ?? 'anonim',
      role: req.authUser?.role ?? 'anonim',
      aksi: `${method} ${req.path}`,
      alasan: `Content-Type tidak diizinkan (${String(contentType ?? 'kosong')})`,
      httpStatus: 415,
    });
    res.status(415).json({
      ok: false,
      status: 415,
      message: 'Content-Type wajib application/json.',
    });
    return;
  }

  next();
}

export function isValidResourceId(id: string): boolean {
  return typeof id === 'string' && VALID_ID_REGEX.test(id);
}

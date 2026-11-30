import crypto from 'node:crypto';
import type { Role, SecurityLogEntry } from '../../shared/types';
import { getDb } from '../store/mock-db';

export function recordSecurityViolation(params: {
  userId: string;
  role: Role | 'anonim';
  aksi: string;
  alasan: string;
  httpStatus: number;
}): SecurityLogEntry {
  const entry: SecurityLogEntry = {
    id: `sec-${crypto.randomUUID().slice(0, 8)}`,
    waktu: new Date().toISOString(),
    userId: params.userId,
    role: params.role,
    aksi: params.aksi,
    alasan: params.alasan,
    httpStatus: params.httpStatus,
  };

  const db = getDb();
  db.securityLogs.unshift(entry);
  if (db.securityLogs.length > 100) {
    db.securityLogs.length = 100;
  }

  console.warn(
    `[SECURITY ${entry.httpStatus}] user=${entry.userId} role=${entry.role} aksi=${entry.aksi} alasan="${entry.alasan}"`
  );

  return entry;
}

export async function listSecurityLogs(): Promise<SecurityLogEntry[]> {
  return [...getDb().securityLogs];
}

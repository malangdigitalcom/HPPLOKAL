import crypto from 'node:crypto';
import type { PurchaseOrderPayload } from '../../shared/types';

const globalForPoSecret = globalThis as unknown as {
  __lokalHppPoSecret?: string;
};

function getPoSecretKey(): string {
  const envKey = process.env.PO_SECRET_KEY?.trim();
  if (envKey && envKey.length >= 32) {
    return envKey;
  }
  if (!globalForPoSecret.__lokalHppPoSecret) {
    globalForPoSecret.__lokalHppPoSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForPoSecret.__lokalHppPoSecret;
}

export function serializePoPayload(payload: PurchaseOrderPayload): string {
  // Deterministic ordered JSON array prevents field-boundary ambiguity.
  return JSON.stringify([
    payload.idPo,
    payload.supplierId,
    payload.namaBahan,
    payload.totalKg,
    payload.hargaGrosirPerKg,
    payload.timestamp,
  ]);
}

export function signPurchaseOrder(payload: PurchaseOrderPayload): string {
  const serialized = serializePoPayload(payload);
  return crypto
    .createHmac('sha256', getPoSecretKey())
    .update(serialized)
    .digest('hex');
}

export function verifyPurchaseOrder(
  payload: PurchaseOrderPayload,
  signature: string
): boolean {
  if (
    !payload ||
    typeof payload.idPo !== 'string' ||
    typeof payload.supplierId !== 'string' ||
    typeof payload.namaBahan !== 'string' ||
    typeof payload.totalKg !== 'number' ||
    typeof payload.hargaGrosirPerKg !== 'number' ||
    typeof payload.timestamp !== 'string' ||
    typeof signature !== 'string'
  ) {
    return false;
  }

  if (!/^[0-9a-f]{64}$/i.test(signature)) {
    return false;
  }

  const expectedHex = signPurchaseOrder(payload);
  const providedBuf = Buffer.from(signature, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (providedBuf.length !== expectedBuf.length || providedBuf.length === 0) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

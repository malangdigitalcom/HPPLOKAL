import crypto from 'node:crypto';
import type { Katalog, ServiceResult, User } from '../../shared/types';
import { recordSecurityViolation } from '../security/log';
import { getDb } from '../store/mock-db';

export async function listKatalogByRole(user: User): Promise<Katalog[]> {
  const db = getDb();
  const userMap = new Map(db.users.map((u) => [u.id, u.nama]));

  const enrich = (item: Katalog): Katalog => ({
    ...item,
    supplierNama: userMap.get(item.supplierId) ?? 'Supplier Lokal',
  });

  if (user.role === 'admin') {
    return db.katalog.map(enrich);
  }
  if (user.role === 'supplier') {
    return db.katalog.filter((k) => k.supplierId === user.id).map(enrich);
  }
  return db.katalog.filter((k) => k.status === 'approved').map(enrich);
}

export async function createKatalog(
  user: User,
  input: {
    namaBahan?: unknown;
    hargaPasarPerKg?: unknown;
    hargaGrosirPerKg?: unknown;
    minKuotaKg?: unknown;
  }
): Promise<ServiceResult<Katalog>> {
  if (user.role !== 'supplier') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: 'CREATE_KATALOG',
      alasan: 'Hanya Supplier yang berhak menambahkan katalog bahan',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Hanya Supplier yang berhak menambahkan katalog bahan.',
    };
  }

  const namaBahan = typeof input.namaBahan === 'string' ? input.namaBahan.trim() : '';
  const hargaPasarPerKg = Number(input.hargaPasarPerKg);
  const hargaGrosirPerKg = Number(input.hargaGrosirPerKg);
  const minKuotaKg = Number(input.minKuotaKg);

  if (!namaBahan || namaBahan.length < 2 || namaBahan.length > 80) {
    return {
      ok: false,
      status: 400,
      message: 'Nama bahan wajib diisi (2–80 karakter).',
    };
  }

  if (
    !Number.isInteger(hargaPasarPerKg) ||
    hargaPasarPerKg <= 0 ||
    hargaPasarPerKg > 100_000_000 ||
    !Number.isInteger(hargaGrosirPerKg) ||
    hargaGrosirPerKg <= 0 ||
    hargaGrosirPerKg > 100_000_000 ||
    !Number.isInteger(minKuotaKg) ||
    minKuotaKg < 1 ||
    minKuotaKg > 100_000
  ) {
    return {
      ok: false,
      status: 400,
      message: 'Harga pasar, harga grosir, dan minimal kuota harus bilangan bulat positif dalam batas wajar.',
    };
  }

  if (hargaGrosirPerKg >= hargaPasarPerKg) {
    return {
      ok: false,
      status: 400,
      message: 'Harga grosir harus lebih rendah daripada harga pasar.',
    };
  }

  const db = getDb();
  const created: Katalog = {
    id: `kat-${crypto.randomUUID().slice(0, 6)}`,
    supplierId: user.id,
    namaBahan,
    hargaPasarPerKg,
    hargaGrosirPerKg,
    minKuotaKg,
    status: 'pending',
  };

  db.katalog.push(created);

  return {
    ok: true,
    status: 201,
    message: 'Katalog berhasil ditambahkan dan menunggu persetujuan Admin.',
    data: {
      ...created,
      supplierNama: user.nama,
    },
  };
}

export async function approveKatalog(
  user: User,
  katalogId: string
): Promise<ServiceResult<Katalog>> {
  if (user.role !== 'admin') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: `APPROVE_KATALOG:${katalogId}`,
      alasan: 'Hanya Admin yang berhak menyetujui katalog',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Hanya Admin yang berhak menyetujui katalog',
    };
  }

  const db = getDb();
  const target = db.katalog.find((k) => k.id === katalogId);
  if (!target) {
    return {
      ok: false,
      status: 404,
      message: 'Katalog tidak ditemukan.',
    };
  }

  target.status = 'approved';

  const existingPooling = db.pooling.find((p) => p.katalogId === target.id);
  if (!existingPooling) {
    db.pooling.push({
      id: `pool-${crypto.randomUUID().slice(0, 6)}`,
      katalogId: target.id,
      status: 'terbuka',
      kontribusi: [],
    });
  }

  const supplier = db.users.find((u) => u.id === target.supplierId);

  return {
    ok: true,
    status: 200,
    message: `Katalog "${target.namaBahan}" disetujui dan kini tampil untuk UMKM.`,
    data: {
      ...target,
      supplierNama: supplier?.nama ?? 'Supplier Lokal',
    },
  };
}

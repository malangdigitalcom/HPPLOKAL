import crypto from 'node:crypto';
import type { BahanResep, Resep, ServiceResult, User } from '../../shared/types';
import { recordSecurityViolation } from '../security/log';
import { getDb } from '../store/mock-db';

export async function listResepByOwner(user: User): Promise<ServiceResult<Resep[]>> {
  if (user.role !== 'umkm') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: 'LIST_RESEP',
      alasan: 'Resep hanya dapat diakses oleh UMKM pemiliknya',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Akses ditolak: Resep produksi hanya dapat diakses oleh UMKM pemiliknya.',
    };
  }

  const db = getDb();
  const milikSaya = db.resep
    .filter((r) => r.umkmId === user.id)
    .map((r) => ({ ...r, bahan: r.bahan.map((b) => ({ ...b })) }));

  return {
    ok: true,
    status: 200,
    message: 'Berhasil memuat resep.',
    data: milikSaya,
  };
}

export async function getResepByIdForUser(
  user: User,
  resepId: string
): Promise<ServiceResult<Resep>> {
  if (user.role !== 'umkm') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: `READ_RESEP:${resepId}`,
      alasan: `Peran ${user.role} tidak berhak mengakses resep UMKM`,
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Akses ditolak: Hanya UMKM pemilik yang berhak membaca data resep.',
    };
  }

  const db = getDb();
  const found = db.resep.find((r) => r.id === resepId);

  if (!found) {
    return {
      ok: false,
      status: 404,
      message: 'Resep tidak ditemukan.',
    };
  }

  if (found.umkmId !== user.id) {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: `IDOR_READ_RESEP:${resepId}`,
      alasan: 'Mencoba membaca resep milik UMKM lain',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Akses ditolak: Resep ini milik UMKM lain dan terisolasi di server.',
    };
  }

  return {
    ok: true,
    status: 200,
    message: 'Resep ditemukan.',
    data: {
      ...found,
      bahan: found.bahan.map((b) => ({ ...b })),
    },
  };
}

export async function saveResepForUser(
  user: User,
  input: {
    id?: unknown;
    namaProduk?: unknown;
    jumlahUnit?: unknown;
    hargaJualPerUnit?: unknown;
    bahan?: unknown;
  }
): Promise<ServiceResult<Resep>> {
  if (user.role !== 'umkm') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: 'SAVE_RESEP',
      alasan: 'Hanya UMKM yang dapat menyimpan resep produksi',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Hanya UMKM yang dapat menyimpan resep produksi.',
    };
  }

  const namaProduk = typeof input.namaProduk === 'string' ? input.namaProduk.trim() : '';
  const jumlahUnit = Number(input.jumlahUnit);
  const hargaJualPerUnit = Number(input.hargaJualPerUnit);

  if (!namaProduk || namaProduk.length > 100) {
    return {
      ok: false,
      status: 400,
      message: 'Nama produk wajib diisi (maksimal 100 karakter).',
    };
  }

  if (!Number.isInteger(jumlahUnit) || jumlahUnit < 1) {
    return {
      ok: false,
      status: 400,
      message: 'Jumlah unit per batch harus bilangan bulat minimal 1.',
    };
  }

  if (!Number.isInteger(hargaJualPerUnit) || hargaJualPerUnit < 0) {
    return {
      ok: false,
      status: 400,
      message: 'Harga jual per unit harus bilangan bulat tidak negatif.',
    };
  }

  if (!Array.isArray(input.bahan) || input.bahan.length === 0) {
    return {
      ok: false,
      status: 400,
      message: 'Resep harus memiliki minimal 1 bahan baku.',
    };
  }

  const db = getDb();
  const approvedKatalogIds = new Set(
    db.katalog.filter((k) => k.status === 'approved').map((k) => k.id)
  );

  const sanitizedBahan: BahanResep[] = [];
  for (const raw of input.bahan) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, status: 400, message: 'Format bahan tidak valid.' };
    }
    const r = raw as Record<string, unknown>;
    const nama = typeof r.nama === 'string' ? r.nama.trim() : '';
    const takaranGram = Number(r.takaranGram);
    const hargaEceranPerKg = Number(r.hargaEceranPerKg);
    const katalogId =
      typeof r.katalogId === 'string' && approvedKatalogIds.has(r.katalogId)
        ? r.katalogId
        : undefined;

    if (!nama || !Number.isFinite(takaranGram) || takaranGram <= 0 || !Number.isFinite(hargaEceranPerKg) || hargaEceranPerKg < 0) {
      return {
        ok: false,
        status: 400,
        message: 'Setiap bahan wajib memiliki nama, takaran gram > 0, dan harga eceran valid.',
      };
    }

    sanitizedBahan.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `b-${crypto.randomUUID().slice(0, 6)}`,
      nama,
      takaranGram: Math.round(takaranGram),
      hargaEceranPerKg: Math.round(hargaEceranPerKg),
      katalogId,
    });
  }

  const targetId = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : undefined;

  if (targetId) {
    const existing = db.resep.find((r) => r.id === targetId);
    if (existing) {
      if (existing.umkmId !== user.id) {
        recordSecurityViolation({
          userId: user.id,
          role: user.role,
          aksi: `IDOR_UPDATE_RESEP:${targetId}`,
          alasan: 'Mencoba mengubah resep milik UMKM lain',
          httpStatus: 403,
        });
        return {
          ok: false,
          status: 403,
          message: 'Akses ditolak: Anda tidak berhak mengubah resep UMKM lain.',
        };
      }
      existing.namaProduk = namaProduk;
      existing.jumlahUnit = jumlahUnit;
      existing.hargaJualPerUnit = hargaJualPerUnit;
      existing.bahan = sanitizedBahan;
      existing.updatedAt = new Date().toISOString();

      return {
        ok: true,
        status: 200,
        message: 'Resep berhasil diperbarui.',
        data: { ...existing, bahan: existing.bahan.map((b) => ({ ...b })) },
      };
    }
  }

  const created: Resep = {
    id: `resep-${crypto.randomUUID().slice(0, 6)}`,
    umkmId: user.id,
    namaProduk,
    jumlahUnit,
    hargaJualPerUnit,
    bahan: sanitizedBahan,
    updatedAt: new Date().toISOString(),
  };

  db.resep.push(created);

  return {
    ok: true,
    status: 201,
    message: 'Resep baru berhasil disimpan secara privat.',
    data: { ...created, bahan: created.bahan.map((b) => ({ ...b })) },
  };
}

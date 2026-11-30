import crypto from 'node:crypto';
import type {
  AdminPoolingView,
  PurchaseOrder,
  PurchaseOrderPayload,
  ServiceResult,
  SupplierPoolingView,
  UmkmPoolingView,
  User,
} from '../../shared/types';
import { signPurchaseOrder } from '../crypto/po-signature';
import { recordSecurityViolation } from '../security/log';
import { getDb } from '../store/mock-db';

function sumKg(kontribusi: Array<{ kg: number }>): number {
  return kontribusi.reduce((acc, item) => acc + item.kg, 0);
}

export async function listPoolingForUmkm(user: User): Promise<UmkmPoolingView[]> {
  const db = getDb();
  const approvedKatalog = db.katalog.filter((k) => k.status === 'approved');

  return approvedKatalog.map((kat) => {
    const pool = db.pooling.find((p) => p.katalogId === kat.id);
    const totalKg = pool ? sumKg(pool.kontribusi) : 0;
    const kontribusiSaya = pool
      ? pool.kontribusi
          .filter((c) => c.umkmId === user.id)
          .reduce((acc, c) => acc + c.kg, 0)
      : 0;

    return {
      id: pool?.id ?? `pool-virtual-${kat.id}`,
      katalogId: kat.id,
      namaBahan: kat.namaBahan,
      hargaPasarPerKg: kat.hargaPasarPerKg,
      hargaGrosirPerKg: kat.hargaGrosirPerKg,
      minKuotaKg: kat.minKuotaKg,
      totalKg,
      sisaKg: Math.max(0, kat.minKuotaKg - totalKg),
      kontribusiSaya,
      status: pool?.status ?? 'terbuka',
    };
  });
}

export async function listPoolingForSupplier(user: User): Promise<SupplierPoolingView[]> {
  const db = getDb();
  const ownKatalog = db.katalog.filter((k) => k.supplierId === user.id);

  return ownKatalog.map((kat) => {
    const pool = db.pooling.find((p) => p.katalogId === kat.id);
    const totalKg = pool ? sumKg(pool.kontribusi) : 0;

    return {
      id: pool?.id ?? `pool-virtual-${kat.id}`,
      katalogId: kat.id,
      namaBahan: kat.namaBahan,
      hargaPasarPerKg: kat.hargaPasarPerKg,
      hargaGrosirPerKg: kat.hargaGrosirPerKg,
      minKuotaKg: kat.minKuotaKg,
      totalKg,
      sisaKg: Math.max(0, kat.minKuotaKg - totalKg),
      status: pool?.status ?? 'terbuka',
      po: pool?.po ? { ...pool.po } : undefined,
    };
  });
}

export async function listPoolingForAdmin(): Promise<AdminPoolingView[]> {
  const db = getDb();
  const userMap = new Map(db.users.map((u) => [u.id, u]));

  return db.katalog.map((kat) => {
    const pool = db.pooling.find((p) => p.katalogId === kat.id);
    const totalKg = pool ? sumKg(pool.kontribusi) : 0;
    const supplier = userMap.get(kat.supplierId);
    const distinctParticipants = pool
      ? new Set(pool.kontribusi.map((c) => c.umkmId)).size
      : 0;

    return {
      id: pool?.id ?? `pool-virtual-${kat.id}`,
      katalogId: kat.id,
      supplierId: kat.supplierId,
      supplierNama: supplier?.nama ?? 'Supplier Lokal',
      supplierWhatsapp: supplier?.whatsapp,
      namaBahan: kat.namaBahan,
      hargaPasarPerKg: kat.hargaPasarPerKg,
      hargaGrosirPerKg: kat.hargaGrosirPerKg,
      minKuotaKg: kat.minKuotaKg,
      totalKg,
      sisaKg: Math.max(0, kat.minKuotaKg - totalKg),
      jumlahPeserta: distinctParticipants,
      status: pool?.status ?? 'terbuka',
      po: pool?.po ? { ...pool.po } : undefined,
    };
  });
}

export async function joinQuota(
  user: User,
  katalogId: string,
  rawKg: unknown
): Promise<ServiceResult<UmkmPoolingView>> {
  if (user.role !== 'umkm') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: `JOIN_QUOTA:${katalogId}`,
      alasan: 'Hanya UMKM yang dapat bergabung ke patungan kuota',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Hanya UMKM yang berhak bergabung ke patungan kuota.',
    };
  }

  const kg = Number(rawKg);
  if (!Number.isInteger(kg) || kg < 1 || kg > 100_000) {
    return {
      ok: false,
      status: 400,
      message: 'Jumlah patungan harus berupa bilangan bulat antara 1 hingga 100.000 kg.',
    };
  }

  // Synchronous critical section (no await between quota check and mutation)
  const db = getDb();
  const katalog = db.katalog.find((k) => k.id === katalogId);
  if (!katalog || katalog.status !== 'approved') {
    return {
      ok: false,
      status: 400,
      message: 'Hanya katalog yang sudah disetujui Admin yang dapat diikuti.',
    };
  }

  let pool = db.pooling.find((p) => p.katalogId === katalog.id);
  if (!pool) {
    pool = {
      id: `pool-${crypto.randomUUID().slice(0, 6)}`,
      katalogId: katalog.id,
      status: 'terbuka',
      kontribusi: [],
    };
    db.pooling.push(pool);
  }

  if (pool.status !== 'terbuka') {
    return {
      ok: false,
      status: 400,
      message: 'Kuota katalog ini sudah penuh atau sudah diterbitkan PO.',
    };
  }

  const currentTotal = sumKg(pool.kontribusi);
  const sisaKg = katalog.minKuotaKg - currentTotal;

  if (kg > sisaKg) {
    return {
      ok: false,
      status: 400,
      message: `Permintaan ${kg} kg melebihi sisa kuota yang tersedia (${sisaKg} kg).`,
    };
  }

  pool.kontribusi.push({
    umkmId: user.id,
    kg,
    waktu: new Date().toISOString(),
  });

  const newTotal = currentTotal + kg;
  if (newTotal >= katalog.minKuotaKg) {
    pool.status = 'penuh';
  }

  const kontribusiSaya = pool.kontribusi
    .filter((c) => c.umkmId === user.id)
    .reduce((acc, c) => acc + c.kg, 0);

  return {
    ok: true,
    status: 200,
    message:
      pool.status === 'penuh'
        ? `Berhasil bergabung ${kg} kg. KUOTA PENUH (${newTotal}/${katalog.minKuotaKg} kg) — harga grosir kini berlaku!`
        : `Berhasil bergabung ${kg} kg ke patungan ${katalog.namaBahan}.`,
    data: {
      id: pool.id,
      katalogId: katalog.id,
      namaBahan: katalog.namaBahan,
      hargaPasarPerKg: katalog.hargaPasarPerKg,
      hargaGrosirPerKg: katalog.hargaGrosirPerKg,
      minKuotaKg: katalog.minKuotaKg,
      totalKg: newTotal,
      sisaKg: Math.max(0, katalog.minKuotaKg - newTotal),
      kontribusiSaya,
      status: pool.status,
    },
  };
}

export async function issuePurchaseOrder(
  user: User,
  katalogId: string,
  transferVerified: unknown
): Promise<ServiceResult<PurchaseOrder>> {
  if (user.role !== 'admin') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: `ISSUE_PO:${katalogId}`,
      alasan: 'Hanya Admin yang berhak menerbitkan Purchase Order',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Hanya Admin yang berhak menerbitkan Purchase Order.',
    };
  }

  if (transferVerified !== true) {
    return {
      ok: false,
      status: 400,
      message: 'Konfirmasi bahwa transfer telah diverifikasi wajib dicentang.',
    };
  }

  const db = getDb();
  const katalog = db.katalog.find((k) => k.id === katalogId);
  const pool = db.pooling.find((p) => p.katalogId === katalogId);

  if (!katalog || !pool) {
    return {
      ok: false,
      status: 404,
      message: 'Data patungan kuota tidak ditemukan.',
    };
  }

  if (pool.status === 'po_terbit' || pool.po) {
    return {
      ok: false,
      status: 409,
      message: 'PO untuk pooling order ini sudah diterbitkan dan tidak boleh ganda.',
    };
  }

  const totalKg = sumKg(pool.kontribusi);
  if (pool.status !== 'penuh' || totalKg < katalog.minKuotaKg) {
    return {
      ok: false,
      status: 400,
      message: 'PO hanya dapat diterbitkan setelah kuota mencapai 100% (KUOTA PENUH).',
    };
  }

  const supplier = db.users.find((u) => u.id === katalog.supplierId);
  const timestamp = new Date().toISOString();
  const idPo = `PO-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  const payload: PurchaseOrderPayload = {
    idPo,
    supplierId: katalog.supplierId,
    namaBahan: katalog.namaBahan,
    totalKg,
    hargaGrosirPerKg: katalog.hargaGrosirPerKg,
    timestamp,
  };

  const signature = signPurchaseOrder(payload);
  const po: PurchaseOrder = {
    ...payload,
    signature,
    supplierNama: supplier?.nama ?? 'Supplier Lokal',
    supplierWhatsapp: supplier?.whatsapp,
  };

  pool.po = po;
  pool.status = 'po_terbit';

  return {
    ok: true,
    status: 201,
    message: `Purchase Order ${idPo} berhasil diterbitkan dan ditandatangani.`,
    data: { ...po },
  };
}

export async function listPurchaseOrdersByRole(
  user: User
): Promise<ServiceResult<PurchaseOrder[]>> {
  if (user.role === 'umkm') {
    recordSecurityViolation({
      userId: user.id,
      role: user.role,
      aksi: 'LIST_PO',
      alasan: 'UMKM tidak berhak mengakses daftar PO Supplier',
      httpStatus: 403,
    });
    return {
      ok: false,
      status: 403,
      message: 'Akses ditolak: Daftar PO hanya tersedia untuk Admin dan Supplier terkait.',
    };
  }

  const db = getDb();
  const allPos = db.pooling
    .filter((p) => Boolean(p.po))
    .map((p) => ({ ...p.po! }));

  if (user.role === 'admin') {
    return {
      ok: true,
      status: 200,
      message: 'Daftar PO berhasil dimuat.',
      data: allPos,
    };
  }

  // Supplier only sees POs belonging to them
  return {
    ok: true,
    status: 200,
    message: 'Daftar PO Supplier berhasil dimuat.',
    data: allPos.filter((po) => po.supplierId === user.id),
  };
}

import crypto from 'node:crypto';
import type {
  Katalog,
  PoolingOrderRecord,
  PurchaseOrder,
  PurchaseOrderPayload,
  Resep,
  Role,
  SecurityLogEntry,
  User,
} from '../../shared/types';
import { hashPassword, verifyPassword } from '../auth/password';
import { signPurchaseOrder } from '../crypto/po-signature';

export interface AuthAccount {
  email: string;
  passwordHash: string;
  userId: string;
}

export interface MockDatabase {
  users: User[];
  katalog: Katalog[];
  resep: Resep[];
  pooling: PoolingOrderRecord[];
  securityLogs: SecurityLogEntry[];
  authAccounts: AuthAccount[];
  adminClaimed: AuthAccount | null;
}

function createInitialDb(): MockDatabase {
  const users: User[] = [
    {
      id: 'admin-1',
      nama: 'Budi Santoso',
      role: 'admin',
      kota: 'Bandung',
      tagline: 'Tim Kurasi & Penerbitan PO Platform',
    },
    {
      id: 'admin-2',
      nama: 'Sari Wulandari',
      role: 'admin',
      kota: 'Jakarta',
      tagline: 'Auditor Kepatuhan & Verifikasi Transfer',
    },
    {
      id: 'sup-1',
      nama: 'Koperasi Kopi Nusantara',
      role: 'supplier',
      kota: 'Garut',
      whatsapp: '6281200000001',
      tagline: 'Pemasok Biji Kopi, Kakao & Kemasan Terkurasi',
    },
    {
      id: 'sup-2',
      nama: 'Sentra Gula Aren & Susu Lokal',
      role: 'supplier',
      kota: 'Tasikmalaya',
      whatsapp: '6281200000002',
      tagline: 'Pemasok Gula Aren Organik, Susu & Krimer Lokal',
    },
    {
      id: 'umkm-1',
      nama: 'Kedai Kopi Senja',
      role: 'umkm',
      kota: 'Bandung',
      tagline: 'Akun Demo Utama · Kedai Minuman Ekraf',
    },
    {
      id: 'umkm-2',
      nama: 'Roastery & Bakehouse Pagi',
      role: 'umkm',
      kota: 'Yogyakarta',
      tagline: 'UMKM Kuliner & Roastery Yogyakarta',
    },
    {
      id: 'umkm-3',
      nama: 'Dapur Kue Lapis Sejahtera',
      role: 'umkm',
      kota: 'Surabaya',
      tagline: 'UMKM Kuliner & Pastry Rumahan',
    },
  ];

  const katalog: Katalog[] = [
    {
      id: 'kat-1',
      supplierId: 'sup-1',
      namaBahan: 'Biji Kopi Lokal',
      hargaPasarPerKg: 120000,
      hargaGrosirPerKg: 88000,
      minKuotaKg: 50,
      status: 'approved',
    },
    {
      id: 'kat-2',
      supplierId: 'sup-2',
      namaBahan: 'Gula Aren Organik Bubuk',
      hargaPasarPerKg: 48000,
      hargaGrosirPerKg: 34000,
      minKuotaKg: 40,
      status: 'approved',
    },
    {
      id: 'kat-3',
      supplierId: 'sup-2',
      namaBahan: 'Susu Bubuk Full Cream Lokal',
      hargaPasarPerKg: 95000,
      hargaGrosirPerKg: 72000,
      minKuotaKg: 30,
      status: 'pending',
    },
    {
      id: 'kat-4',
      supplierId: 'sup-1',
      namaBahan: 'Biji Kakao Fermentasi Grade A',
      hargaPasarPerKg: 110000,
      hargaGrosirPerKg: 82000,
      minKuotaKg: 25,
      status: 'approved',
    },
    {
      id: 'kat-5',
      supplierId: 'sup-1',
      namaBahan: 'Kemasan Standing Pouch Craft 250g',
      hargaPasarPerKg: 65000,
      hargaGrosirPerKg: 46000,
      minKuotaKg: 60,
      status: 'approved',
    },
    {
      id: 'kat-6',
      supplierId: 'sup-2',
      namaBahan: 'Krimer Nabati Premium Lokal',
      hargaPasarPerKg: 58000,
      hargaGrosirPerKg: 42000,
      minKuotaKg: 40,
      status: 'approved',
    },
    {
      id: 'kat-7',
      supplierId: 'sup-1',
      namaBahan: 'Sirup Karamel Artisan Lokal',
      hargaPasarPerKg: 78000,
      hargaGrosirPerKg: 56000,
      minKuotaKg: 20,
      status: 'pending',
    },
  ];

  const demoPoPayload: PurchaseOrderPayload = {
    idPo: 'PO-2026-DEMO01',
    supplierId: 'sup-2',
    namaBahan: 'Krimer Nabati Premium Lokal',
    totalKg: 40,
    hargaGrosirPerKg: 42000,
    timestamp: '2026-11-29T15:00:00.000Z',
  };
  const demoPo: PurchaseOrder = {
    ...demoPoPayload,
    supplierNama: 'Sentra Gula Aren & Susu Lokal',
    supplierWhatsapp: '6281200000002',
    signature: signPurchaseOrder(demoPoPayload),
  };

  const pooling: PoolingOrderRecord[] = [
    {
      id: 'pool-1',
      katalogId: 'kat-1',
      status: 'terbuka',
      kontribusi: [
        { umkmId: 'umkm-2', kg: 25, waktu: '2026-11-28T09:15:00.000Z' },
        { umkmId: 'umkm-3', kg: 15, waktu: '2026-11-29T10:30:00.000Z' },
      ],
    },
    {
      id: 'pool-2',
      katalogId: 'kat-2',
      status: 'terbuka',
      kontribusi: [
        { umkmId: 'umkm-2', kg: 15, waktu: '2026-11-29T11:00:00.000Z' },
      ],
    },
    {
      id: 'pool-4',
      katalogId: 'kat-4',
      status: 'terbuka',
      kontribusi: [
        { umkmId: 'umkm-3', kg: 10, waktu: '2026-11-29T14:20:00.000Z' },
      ],
    },
    {
      id: 'pool-5',
      katalogId: 'kat-5',
      status: 'penuh',
      kontribusi: [
        { umkmId: 'umkm-2', kg: 35, waktu: '2026-11-29T12:10:00.000Z' },
        { umkmId: 'umkm-3', kg: 25, waktu: '2026-11-29T13:45:00.000Z' },
      ],
    },
    {
      id: 'pool-6',
      katalogId: 'kat-6',
      status: 'po_terbit',
      kontribusi: [
        { umkmId: 'umkm-1', kg: 20, waktu: '2026-11-29T08:40:00.000Z' },
        { umkmId: 'umkm-2', kg: 20, waktu: '2026-11-29T10:05:00.000Z' },
      ],
      po: demoPo,
    },
  ];

  const resep: Resep[] = [
    {
      id: 'resep-1',
      umkmId: 'umkm-1',
      namaProduk: 'Es Kopi Susu Gula Aren (Batch 100 Cup)',
      jumlahUnit: 100,
      hargaJualPerUnit: 18000,
      updatedAt: '2026-11-29T08:00:00.000Z',
      bahan: [
        {
          id: 'b-1',
          nama: 'Biji Kopi Lokal',
          takaranGram: 1800,
          hargaEceranPerKg: 120000,
          katalogId: 'kat-1',
        },
        {
          id: 'b-2',
          nama: 'Gula Aren Organik Bubuk',
          takaranGram: 1500,
          hargaEceranPerKg: 48000,
          katalogId: 'kat-2',
        },
        {
          id: 'b-3',
          nama: 'Susu Cair UHT & Es Batu',
          takaranGram: 12000,
          hargaEceranPerKg: 21000,
        },
      ],
    },
    {
      id: 'resep-4',
      umkmId: 'umkm-1',
      namaProduk: 'Es Cokelat Kopi Signature (Batch 80 Cup)',
      jumlahUnit: 80,
      hargaJualPerUnit: 22000,
      updatedAt: '2026-11-29T10:15:00.000Z',
      bahan: [
        {
          id: 'b-7',
          nama: 'Biji Kakao Fermentasi Grade A',
          takaranGram: 1600,
          hargaEceranPerKg: 110000,
          katalogId: 'kat-4',
        },
        {
          id: 'b-8',
          nama: 'Krimer Nabati Premium Lokal',
          takaranGram: 2400,
          hargaEceranPerKg: 58000,
          katalogId: 'kat-6',
        },
        {
          id: 'b-9',
          nama: 'Biji Kopi Lokal',
          takaranGram: 1200,
          hargaEceranPerKg: 120000,
          katalogId: 'kat-1',
        },
      ],
    },
    {
      id: 'resep-2',
      umkmId: 'umkm-2',
      namaProduk: 'Brownies Kopi Kakao Premium (Batch 40 Box)',
      jumlahUnit: 40,
      hargaJualPerUnit: 48000,
      updatedAt: '2026-11-29T09:30:00.000Z',
      bahan: [
        {
          id: 'b-4',
          nama: 'Biji Kakao Fermentasi Grade A',
          takaranGram: 3200,
          hargaEceranPerKg: 110000,
          katalogId: 'kat-4',
        },
        {
          id: 'b-5',
          nama: 'Biji Kopi Lokal (Ekstrak)',
          takaranGram: 800,
          hargaEceranPerKg: 120000,
          katalogId: 'kat-1',
        },
        {
          id: 'b-6',
          nama: 'Mentega & Tepung Kue',
          takaranGram: 6000,
          hargaEceranPerKg: 35000,
        },
      ],
    },
    {
      id: 'resep-3',
      umkmId: 'umkm-3',
      namaProduk: 'Kue Lapis Aren & Kakao Klasik (Batch 25 Loyang)',
      jumlahUnit: 25,
      hargaJualPerUnit: 85000,
      updatedAt: '2026-11-29T11:45:00.000Z',
      bahan: [
        {
          id: 'b-10',
          nama: 'Gula Aren Organik Bubuk',
          takaranGram: 5000,
          hargaEceranPerKg: 48000,
          katalogId: 'kat-2',
        },
        {
          id: 'b-11',
          nama: 'Biji Kakao Fermentasi Grade A',
          takaranGram: 2000,
          hargaEceranPerKg: 110000,
          katalogId: 'kat-4',
        },
        {
          id: 'b-12',
          nama: 'Telur, Mentega & Tepung Terigu',
          takaranGram: 12000,
          hargaEceranPerKg: 38000,
        },
      ],
    },
  ];

  return {
    users,
    katalog,
    resep,
    pooling,
    securityLogs: [],
    authAccounts: [],
    adminClaimed: null,
  };
}

const globalForDb = globalThis as unknown as {
  __lokalHppDb?: MockDatabase;
};

export function getDb(): MockDatabase {
  if (!globalForDb.__lokalHppDb) {
    globalForDb.__lokalHppDb = createInitialDb();
  }
  return globalForDb.__lokalHppDb;
}

export async function resetDbForTesting(): Promise<void> {
  globalForDb.__lokalHppDb = createInitialDb();
}

export async function findUserById(userId: string): Promise<User | undefined> {
  return getDb().users.find((u) => u.id === userId);
}

const DEMO_USER_IDS = new Set([
  'admin-1',
  'admin-2',
  'sup-1',
  'sup-2',
  'umkm-1',
  'umkm-2',
  'umkm-3',
]);

export async function listUsersPublic(): Promise<User[]> {
  return getDb()
    .users.filter((u) => DEMO_USER_IDS.has(u.id))
    .map((u) => ({ ...u }));
}

export async function findOrCreateCustomUser(params: {
  nama: string;
  role: Role;
  kota: string;
  whatsapp?: string;
}): Promise<User> {
  const db = getDb();
  const normalizedName = params.nama.trim().toLowerCase();
  const existing = db.users.find(
    (u) =>
      !DEMO_USER_IDS.has(u.id) &&
      u.role === params.role &&
      u.nama.trim().toLowerCase() === normalizedName
  );
  if (existing) {
    return existing;
  }

  const cleanWa = params.whatsapp ? params.whatsapp.replace(/\D/g, '') : '';
  const created: User = {
    id: `${params.role}-${crypto.randomUUID().slice(0, 6)}`,
    nama: params.nama.trim(),
    role: params.role,
    kota: params.kota.trim() || 'Indonesia',
    whatsapp: params.role === 'supplier' && cleanWa ? cleanWa : undefined,
    tagline:
      params.role === 'umkm'
        ? 'Akun UMKM Terdaftar'
        : params.role === 'supplier'
          ? 'Supplier Lokal Terdaftar'
          : 'Admin Kurasi Terdaftar',
  };

  db.users.push(created);
  return created;
}

export async function registerAccountWithPassword(params: {
  email: string;
  password: string;
  nama: string;
  role: 'umkm' | 'supplier';
  kota: string;
  whatsapp?: string;
}): Promise<{ ok: true; user: User } | { ok: false; status: number; message: string }> {
  const db = getDb();
  const normalizedEmail = params.email.trim().toLowerCase();

  if (db.authAccounts.some((acc) => acc.email === normalizedEmail)) {
    return {
      ok: false,
      status: 409,
      message: 'Email ini sudah terdaftar. Silakan masuk menggunakan kata sandi Anda.',
    };
  }

  const cleanWa = params.whatsapp ? params.whatsapp.replace(/\D/g, '') : '';
  const user: User = {
    id: `${params.role}-${crypto.randomUUID().slice(0, 6)}`,
    nama: params.nama.trim(),
    role: params.role,
    kota: params.kota.trim() || 'Indonesia',
    whatsapp: params.role === 'supplier' && cleanWa ? cleanWa : undefined,
    tagline: params.role === 'umkm' ? 'Akun UMKM Terdaftar' : 'Supplier Lokal Terdaftar',
  };

  db.users.push(user);
  db.authAccounts.push({
    email: normalizedEmail,
    passwordHash: hashPassword(params.password),
    userId: user.id,
  });

  return { ok: true, user };
}

export async function authenticateAccountWithPassword(
  email: string,
  password: string
): Promise<User | null> {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const account = db.authAccounts.find((acc) => acc.email === normalizedEmail);
  if (!account) {
    return null;
  }
  if (!verifyPassword(password, account.passwordHash)) {
    return null;
  }
  const user = db.users.find((u) => u.id === account.userId);
  return user ? { ...user } : null;
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getAdminAuthStatus(): { envConfigured: boolean; claimed: boolean } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const db = getDb();
  return {
    envConfigured: Boolean(envPass),
    claimed: Boolean(db.adminClaimed),
  };
}

export async function claimFirstRunAdmin(params: {
  email: string;
  password: string;
  nama?: string;
}): Promise<{ ok: true; user: User } | { ok: false; status: number; message: string }> {
  const status = getAdminAuthStatus();
  if (status.envConfigured || status.claimed) {
    return {
      ok: false,
      status: 409,
      message: 'Akses Admin sudah diaktifkan atau dikunci oleh konfigurasi server.',
    };
  }

  const db = getDb();
  const normalizedEmail = params.email.trim().toLowerCase();
  if (db.authAccounts.some((acc) => acc.email === normalizedEmail)) {
    return {
      ok: false,
      status: 409,
      message: 'Email tersebut sudah terdaftar pada akun lain.',
    };
  }

  const adminUser = db.users.find((u) => u.id === 'admin-1');
  if (!adminUser) {
    return { ok: false, status: 500, message: 'Profil Admin tidak ditemukan.' };
  }

  if (params.nama && params.nama.trim().length >= 2) {
    adminUser.nama = params.nama.trim().slice(0, 60);
  }

  const record: AuthAccount = {
    email: normalizedEmail,
    passwordHash: hashPassword(params.password),
    userId: adminUser.id,
  };
  db.adminClaimed = record;
  db.authAccounts.push(record);

  return { ok: true, user: { ...adminUser } };
}

export async function authenticateAdmin(params: {
  email?: string;
  password: string;
}): Promise<User | null> {
  const db = getDb();
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  if (envPass) {
    if (!timingSafeStringMatch(params.password, envPass)) {
      return null;
    }
    const adminUser = db.users.find((u) => u.id === 'admin-1');
    return adminUser ? { ...adminUser } : null;
  }

  if (!db.adminClaimed) {
    return null;
  }

  if (params.email && params.email.trim().toLowerCase() !== db.adminClaimed.email) {
    return null;
  }

  if (!verifyPassword(params.password, db.adminClaimed.passwordHash)) {
    return null;
  }

  const adminUser = db.users.find((u) => u.id === db.adminClaimed!.userId);
  return adminUser ? { ...adminUser } : null;
}

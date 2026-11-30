import crypto from 'node:crypto';
import type {
  Katalog,
  PoolingOrderRecord,
  Resep,
  Role,
  SecurityLogEntry,
  User,
} from '../../shared/types';

export interface MockDatabase {
  users: User[];
  katalog: Katalog[];
  resep: Resep[];
  pooling: PoolingOrderRecord[];
  securityLogs: SecurityLogEntry[];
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
      id: 'sup-1',
      nama: 'Koperasi Kopi Nusantara',
      role: 'supplier',
      kota: 'Garut',
      whatsapp: '6281200000001',
      tagline: 'Pemasok Biji Kopi & Kakao Terkurasi',
    },
    {
      id: 'sup-2',
      nama: 'Sentra Gula Aren & Susu Lokal',
      role: 'supplier',
      kota: 'Tasikmalaya',
      whatsapp: '6281200000002',
      tagline: 'Pemasok Gula Aren Organik & Bahan Minuman',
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
  ];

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
  ];

  return {
    users,
    katalog,
    resep,
    pooling,
    securityLogs: [],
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

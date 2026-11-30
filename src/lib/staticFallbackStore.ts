import type {
  AdminPoolingView,
  BahanResep,
  Katalog,
  PoolingOrderRecord,
  PurchaseOrder,
  PurchaseOrderPayload,
  Resep,
  Role,
  SupplierPoolingView,
  UmkmPoolingView,
  User,
} from '../../shared/types';

interface StaticAuthAccount {
  email: string;
  passwordHash: string;
  userId: string;
}

interface StaticDbState {
  users: User[];
  katalog: Katalog[];
  resep: Resep[];
  pooling: PoolingOrderRecord[];
  authAccounts?: StaticAuthAccount[];
  adminClaimed?: StaticAuthAccount | null;
  poSecretHex?: string;
}

const DB_STORAGE_KEY = 'lokalhpp_static_db_v2';
const SESSION_STORAGE_KEY = 'lokalhpp_static_session_v1';

function createInitialStaticDb(): StaticDbState {
  return {
    users: [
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
    ],
    katalog: [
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
    ],
    pooling: [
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
        kontribusi: [{ umkmId: 'umkm-2', kg: 15, waktu: '2026-11-29T11:00:00.000Z' }],
      },
      {
        id: 'pool-4',
        katalogId: 'kat-4',
        status: 'terbuka',
        kontribusi: [{ umkmId: 'umkm-3', kg: 10, waktu: '2026-11-29T14:20:00.000Z' }],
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
        po: {
          idPo: 'PO-2026-DEMO01',
          supplierId: 'sup-2',
          supplierNama: 'Sentra Gula Aren & Susu Lokal',
          supplierWhatsapp: '6281200000002',
          namaBahan: 'Krimer Nabati Premium Lokal',
          totalKg: 40,
          hargaGrosirPerKg: 42000,
          timestamp: '2026-11-29T15:00:00.000Z',
          signature: '',
        },
      },
    ],
    resep: [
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
    ],
  };
}

function loadStaticDb(): StaticDbState {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as StaticDbState;
    }
  } catch {
    // Ignore storage read errors
  }
  const initial = createInitialStaticDb();
  saveStaticDb(initial);
  return initial;
}

function saveStaticDb(db: StaticDbState): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

function getCurrentStaticUser(db: StaticDbState): User | null {
  try {
    const userId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!userId) return null;
    return db.users.find((u) => u.id === userId) ?? null;
  } catch {
    return null;
  }
}

function setCurrentStaticUser(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_STORAGE_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function signWithWebCrypto(
  db: StaticDbState,
  payload: PurchaseOrderPayload
): Promise<string> {
  if (!db.poSecretHex) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    db.poSecretHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    saveStaticDb(db);
  }
  const keyBytes = new Uint8Array(
    db.poSecretHex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
  );
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const serialized = JSON.stringify([
    payload.idPo,
    payload.supplierId,
    payload.namaBahan,
    payload.totalKg,
    payload.hargaGrosirPerKg,
    payload.timestamp,
  ]);
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    new TextEncoder().encode(serialized)
  );
  return Array.from(new Uint8Array(sigBuf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleStaticFallbackRequest(
  url: string,
  options: RequestInit = {}
): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  data?: unknown;
  user?: unknown;
  users?: unknown;
  valid?: boolean;
}> {
  const path = url.split('?')[0];
  const method = (options.method ?? 'GET').toUpperCase();
  let body: Record<string, unknown> = {};
  if (typeof options.body === 'string' && options.body) {
    try {
      body = JSON.parse(options.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }

  const db = loadStaticDb();
  let mutatedSeedSig = false;
  for (const p of db.pooling) {
    if (p.po && !p.po.signature) {
      p.po.signature = await signWithWebCrypto(db, {
        idPo: p.po.idPo,
        supplierId: p.po.supplierId,
        namaBahan: p.po.namaBahan,
        totalKg: p.po.totalKg,
        hargaGrosirPerKg: p.po.hargaGrosirPerKg,
        timestamp: p.po.timestamp,
      });
      mutatedSeedSig = true;
    }
  }
  if (mutatedSeedSig) {
    saveStaticDb(db);
  }

  const DEMO_IDS = new Set(['admin-1', 'admin-2', 'sup-1', 'sup-2', 'umkm-1', 'umkm-2', 'umkm-3']);

  if (path === '/api/auth/demo-users' && method === 'GET') {
    const demoUsers = db.users.filter((u) => DEMO_IDS.has(u.id));
    return {
      ok: true,
      status: 200,
      users: db.adminClaimed ? demoUsers.filter((u) => u.role !== 'admin') : demoUsers,
    };
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const demoUserId = typeof body.demoUserId === 'string' ? body.demoUserId.trim() : '';
    const user = db.users.find((u) => u.id === demoUserId);
    if (!user) {
      return { ok: false, status: 400, message: 'Akun demo tidak ditemukan di sistem.' };
    }
    if (user.role === 'admin' && db.adminClaimed) {
      return {
        ok: false,
        status: 403,
        message: 'Akses Admin dilindungi kata sandi. Silakan masuk melalui tab Akses Admin di /login.',
      };
    }
    setCurrentStaticUser(user.id);
    return { ok: true, status: 200, user };
  }

  if (path === '/api/auth/custom-login' && method === 'POST') {
    const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
    const role = body.role;
    const kota = typeof body.kota === 'string' ? body.kota.trim() : '';
    const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';

    if (!nama || nama.length < 2 || nama.length > 60) {
      return {
        ok: false,
        status: 400,
        message: 'Nama usaha atau nama pengguna wajib diisi (2–60 karakter).',
      };
    }
    if (role !== 'umkm' && role !== 'supplier') {
      return {
        ok: false,
        status: 400,
        message: 'Simulasi profil cepat hanya tersedia untuk peran UMKM atau Supplier.',
      };
    }

    let user = db.users.find(
      (u) => u.role === role && u.nama.toLowerCase() === nama.toLowerCase()
    );
    if (!user) {
      const cleanWa = whatsapp.replace(/\D/g, '');
      user = {
        id: `${role}-${Math.random().toString(36).slice(2, 8)}`,
        nama,
        role: role as Role,
        kota: kota || 'Indonesia',
        whatsapp: role === 'supplier' && cleanWa ? cleanWa : undefined,
        tagline:
          role === 'umkm'
            ? 'Akun UMKM Terdaftar'
            : role === 'supplier'
              ? 'Supplier Lokal Terdaftar'
              : 'Admin Kurasi Terdaftar',
      };
      db.users.push(user);
      saveStaticDb(db);
    }
    setCurrentStaticUser(user.id);
    return { ok: true, status: 200, user };
  }

  const hashStaticPassword = async (password: string): Promise<string> => {
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = Array.from(saltBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const hashHex = Array.from(new Uint8Array(derivedBits), (b) => b.toString(16).padStart(2, '0')).join('');
    return `${saltHex}:${hashHex}`;
  };

  const verifyStaticPassword = async (password: string, stored: string): Promise<boolean> => {
    const [saltHex, expectedHash] = stored.split(':');
    if (!saltHex || !expectedHash) return false;
    const saltBytes = new Uint8Array((saltHex.match(/.{1,2}/g) ?? []).map((b) => parseInt(b, 16)));
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const actualHash = Array.from(new Uint8Array(derivedBits), (b) => b.toString(16).padStart(2, '0')).join('');
    return actualHash === expectedHash;
  };

  if (path === '/api/auth/register' && method === 'POST') {
    const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role;
    const kota = typeof body.kota === 'string' ? body.kota.trim() : '';
    const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';

    if (!nama || nama.length < 2 || nama.length > 60) {
      return { ok: false, status: 400, message: 'Nama usaha atau nama lengkap wajib diisi (2–60 karakter).' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, status: 400, message: 'Format email tidak valid.' };
    }
    if (
      password.length < 8 ||
      password.length > 128 ||
      !/[a-zA-Z]/.test(password) ||
      !/\d/.test(password)
    ) {
      return {
        ok: false,
        status: 400,
        message: 'Kata sandi wajib 8–128 karakter dan mengandung kombinasi huruf serta angka.',
      };
    }
    if (role !== 'umkm' && role !== 'supplier') {
      return { ok: false, status: 400, message: 'Pendaftaran akun baru hanya tersedia untuk peran UMKM atau Supplier.' };
    }

    const accounts = db.authAccounts ?? [];
    if (accounts.some((a) => a.email === email)) {
      return { ok: false, status: 409, message: 'Email ini sudah terdaftar. Silakan masuk menggunakan kata sandi Anda.' };
    }

    const passwordHash = await hashStaticPassword(password);
    const cleanWa = whatsapp.replace(/\D/g, '');
    const user: User = {
      id: `${role}-${Math.random().toString(36).slice(2, 8)}`,
      nama,
      role,
      kota: kota || 'Indonesia',
      whatsapp: role === 'supplier' && cleanWa ? cleanWa : undefined,
      tagline: role === 'umkm' ? 'Akun UMKM Terdaftar' : 'Supplier Lokal Terdaftar',
    };
    db.users.push(user);
    db.authAccounts = [...accounts, { email, passwordHash, userId: user.id }];
    saveStaticDb(db);
    setCurrentStaticUser(user.id);
    return { ok: true, status: 201, message: 'Pendaftaran akun berhasil.', user };
  }

  if (path === '/api/auth/password-login' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) {
      return { ok: false, status: 400, message: 'Email dan kata sandi wajib diisi.' };
    }

    const accounts = db.authAccounts ?? [];
    const acc = accounts.find((a) => a.email === email);
    if (!acc || !(await verifyStaticPassword(password, acc.passwordHash))) {
      return { ok: false, status: 401, message: 'Email atau kata sandi salah. Silakan periksa kembali.' };
    }

    const user = db.users.find((u) => u.id === acc.userId);
    if (!user) {
      return { ok: false, status: 401, message: 'Akun tidak ditemukan.' };
    }
    setCurrentStaticUser(user.id);
    return { ok: true, status: 200, user };
  }

  if (path === '/api/auth/admin-status' && method === 'GET') {
    return {
      ok: true,
      status: 200,
      data: {
        envConfigured: false,
        claimed: Boolean(db.adminClaimed),
      },
    };
  }

  if (path === '/api/auth/admin-claim' && method === 'POST') {
    if (db.adminClaimed) {
      return { ok: false, status: 409, message: 'Akses Admin sudah diaktifkan sebelumnya.' };
    }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const nama = typeof body.nama === 'string' ? body.nama.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, status: 400, message: 'Format email Admin tidak valid.' };
    }
    if (
      password.length < 8 ||
      password.length > 128 ||
      !/[a-zA-Z]/.test(password) ||
      !/\d/.test(password)
    ) {
      return {
        ok: false,
        status: 400,
        message: 'Kata sandi Admin wajib 8–128 karakter dan mengandung kombinasi huruf serta angka.',
      };
    }
    const accounts = db.authAccounts ?? [];
    if (accounts.some((a) => a.email === email)) {
      return { ok: false, status: 409, message: 'Email tersebut sudah terdaftar pada akun lain.' };
    }

    const adminUser = db.users.find((u) => u.id === 'admin-1');
    if (!adminUser) {
      return { ok: false, status: 500, message: 'Profil Admin tidak ditemukan.' };
    }
    if (nama && nama.length >= 2) {
      adminUser.nama = nama.slice(0, 60);
    }

    const record: StaticAuthAccount = {
      email,
      passwordHash: await hashStaticPassword(password),
      userId: adminUser.id,
    };
    db.adminClaimed = record;
    db.authAccounts = [...accounts, record];
    saveStaticDb(db);
    setCurrentStaticUser(adminUser.id);
    return { ok: true, status: 201, message: 'Akun Admin berhasil diaktifkan.', user: adminUser };
  }

  if (path === '/api/auth/admin-login' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      return { ok: false, status: 400, message: 'Kata sandi / passcode Admin wajib diisi.' };
    }
    const claimed = db.adminClaimed;
    if (!claimed) {
      return { ok: false, status: 401, message: 'Akses Admin belum diaktifkan.' };
    }
    if (email && email !== claimed.email) {
      return { ok: false, status: 401, message: 'Email atau kata sandi Admin tidak sesuai.' };
    }
    if (!(await verifyStaticPassword(password, claimed.passwordHash))) {
      return { ok: false, status: 401, message: 'Email atau kata sandi Admin tidak sesuai.' };
    }
    const adminUser = db.users.find((u) => u.id === claimed.userId);
    if (!adminUser) {
      return { ok: false, status: 401, message: 'Akun Admin tidak ditemukan.' };
    }
    setCurrentStaticUser(adminUser.id);
    return { ok: true, status: 200, user: adminUser };
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    setCurrentStaticUser(null);
    return { ok: true, status: 200, message: 'Berhasil keluar dari sesi.' };
  }

  if (path === '/api/po/verify' && method === 'POST') {
    const payload: PurchaseOrderPayload = {
      idPo: typeof body.idPo === 'string' ? body.idPo.trim() : '',
      supplierId: typeof body.supplierId === 'string' ? body.supplierId.trim() : '',
      namaBahan: typeof body.namaBahan === 'string' ? body.namaBahan.trim() : '',
      totalKg: Number(body.totalKg),
      hargaGrosirPerKg: Number(body.hargaGrosirPerKg),
      timestamp: typeof body.timestamp === 'string' ? body.timestamp.trim() : '',
    };
    const sig = typeof body.signature === 'string' ? body.signature.trim().toLowerCase() : '';
    const expected = (await signWithWebCrypto(db, payload)).toLowerCase();
    const valid = Boolean(sig) && sig.length === 64 && sig === expected;
    return valid
      ? {
          ok: true,
          status: 200,
          valid: true,
          message: 'Tanda tangan PO valid dan terverifikasi.',
        }
      : {
          ok: false,
          status: 400,
          valid: false,
          message: 'INVALID_SIGNATURE — Data PO telah diubah atau tanda tangan tidak cocok.',
        };
  }

  // Protected routes below
  const user = getCurrentStaticUser(db);
  if (!user) {
    return { ok: false, status: 401, message: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.' };
  }

  if (path === '/api/auth/session' && method === 'GET') {
    return { ok: true, status: 200, user };
  }

  const userMap = new Map(db.users.map((u) => [u.id, u]));

  if (path === '/api/katalog' && method === 'GET') {
    const enrich = (k: Katalog): Katalog => ({
      ...k,
      supplierNama: userMap.get(k.supplierId)?.nama ?? 'Supplier Lokal',
    });
    const list =
      user.role === 'admin'
        ? db.katalog.map(enrich)
        : user.role === 'supplier'
          ? db.katalog.filter((k) => k.supplierId === user.id).map(enrich)
          : db.katalog.filter((k) => k.status === 'approved').map(enrich);
    return { ok: true, status: 200, data: list };
  }

  if (path === '/api/katalog' && method === 'POST') {
    if (user.role !== 'supplier') {
      return { ok: false, status: 403, message: 'Hanya Supplier yang berhak menambahkan katalog bahan.' };
    }
    const namaBahan = typeof body.namaBahan === 'string' ? body.namaBahan.trim() : '';
    const hargaPasarPerKg = Number(body.hargaPasarPerKg);
    const hargaGrosirPerKg = Number(body.hargaGrosirPerKg);
    const minKuotaKg = Number(body.minKuotaKg);

    if (
      !namaBahan ||
      !Number.isInteger(hargaPasarPerKg) ||
      hargaPasarPerKg <= 0 ||
      !Number.isInteger(hargaGrosirPerKg) ||
      hargaGrosirPerKg <= 0 ||
      !Number.isInteger(minKuotaKg) ||
      minKuotaKg < 1
    ) {
      return {
        ok: false,
        status: 400,
        message: 'Nama bahan, harga pasar, harga grosir, dan minimal kuota harus valid.',
      };
    }
    if (hargaGrosirPerKg >= hargaPasarPerKg) {
      return { ok: false, status: 400, message: 'Harga grosir harus lebih rendah daripada harga pasar.' };
    }
    const created: Katalog = {
      id: `kat-${Math.random().toString(36).slice(2, 8)}`,
      supplierId: user.id,
      namaBahan,
      hargaPasarPerKg,
      hargaGrosirPerKg,
      minKuotaKg,
      status: 'pending',
    };
    db.katalog.push(created);
    saveStaticDb(db);
    return {
      ok: true,
      status: 201,
      message: 'Katalog berhasil ditambahkan dan menunggu persetujuan Admin.',
      data: { ...created, supplierNama: user.nama },
    };
  }

  const approveMatch = path.match(/^\/api\/katalog\/([^/]+)\/approve$/);
  if (approveMatch && method === 'POST') {
    if (user.role !== 'admin') {
      return { ok: false, status: 403, message: 'Hanya Admin yang berhak menyetujui katalog' };
    }
    const kat = db.katalog.find((k) => k.id === approveMatch[1]);
    if (!kat) return { ok: false, status: 404, message: 'Katalog tidak ditemukan.' };
    kat.status = 'approved';
    if (!db.pooling.some((p) => p.katalogId === kat.id)) {
      db.pooling.push({
        id: `pool-${Math.random().toString(36).slice(2, 8)}`,
        katalogId: kat.id,
        status: 'terbuka',
        kontribusi: [],
      });
    }
    saveStaticDb(db);
    return { ok: true, status: 200, message: `Katalog "${kat.namaBahan}" disetujui.`, data: kat };
  }

  if (path === '/api/resep' && method === 'GET') {
    if (user.role !== 'umkm') {
      return { ok: false, status: 403, message: 'Akses ditolak: Resep hanya untuk UMKM pemilik.' };
    }
    return {
      ok: true,
      status: 200,
      data: db.resep.filter((r) => r.umkmId === user.id),
    };
  }

  if ((path === '/api/resep' && method === 'POST') || (path.startsWith('/api/resep/') && method === 'PUT')) {
    if (user.role !== 'umkm') {
      return { ok: false, status: 403, message: 'Hanya UMKM yang dapat menyimpan resep.' };
    }
    const targetId = method === 'PUT' ? path.replace('/api/resep/', '') : undefined;
    const namaProduk = typeof body.namaProduk === 'string' ? body.namaProduk.trim() : '';
    const jumlahUnit = Number(body.jumlahUnit);
    const hargaJualPerUnit = Number(body.hargaJualPerUnit);
    const bahan = Array.isArray(body.bahan) ? (body.bahan as BahanResep[]) : [];

    if (!namaProduk || !Number.isInteger(jumlahUnit) || jumlahUnit < 1 || bahan.length === 0) {
      return { ok: false, status: 400, message: 'Lengkapi nama produk, jumlah unit >= 1, dan bahan.' };
    }

    if (targetId) {
      const existing = db.resep.find((r) => r.id === targetId);
      if (existing) {
        if (existing.umkmId !== user.id) {
          return { ok: false, status: 403, message: 'Akses ditolak: Resep milik UMKM lain.' };
        }
        existing.namaProduk = namaProduk;
        existing.jumlahUnit = jumlahUnit;
        existing.hargaJualPerUnit = Math.max(0, Math.round(hargaJualPerUnit));
        existing.bahan = bahan;
        existing.updatedAt = new Date().toISOString();
        saveStaticDb(db);
        return { ok: true, status: 200, message: 'Resep berhasil diperbarui.', data: existing };
      }
    }

    const created: Resep = {
      id: `resep-${Math.random().toString(36).slice(2, 8)}`,
      umkmId: user.id,
      namaProduk,
      jumlahUnit,
      hargaJualPerUnit: Math.max(0, Math.round(hargaJualPerUnit)),
      bahan,
      updatedAt: new Date().toISOString(),
    };
    db.resep.push(created);
    saveStaticDb(db);
    return { ok: true, status: 201, message: 'Resep baru berhasil disimpan secara privat.', data: created };
  }

  if (path === '/api/pooling' && method === 'GET') {
    if (user.role === 'umkm') {
      const list: UmkmPoolingView[] = db.katalog
        .filter((k) => k.status === 'approved')
        .map((kat) => {
          const pool = db.pooling.find((p) => p.katalogId === kat.id);
          const totalKg = pool ? pool.kontribusi.reduce((a, b) => a + b.kg, 0) : 0;
          const kontribusiSaya = pool
            ? pool.kontribusi.filter((c) => c.umkmId === user.id).reduce((a, b) => a + b.kg, 0)
            : 0;
          return {
            id: pool?.id ?? `pool-${kat.id}`,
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
      return { ok: true, status: 200, data: list };
    }
    if (user.role === 'supplier') {
      const list: SupplierPoolingView[] = db.katalog
        .filter((k) => k.supplierId === user.id)
        .map((kat) => {
          const pool = db.pooling.find((p) => p.katalogId === kat.id);
          const totalKg = pool ? pool.kontribusi.reduce((a, b) => a + b.kg, 0) : 0;
          return {
            id: pool?.id ?? `pool-${kat.id}`,
            katalogId: kat.id,
            namaBahan: kat.namaBahan,
            hargaPasarPerKg: kat.hargaPasarPerKg,
            hargaGrosirPerKg: kat.hargaGrosirPerKg,
            minKuotaKg: kat.minKuotaKg,
            totalKg,
            sisaKg: Math.max(0, kat.minKuotaKg - totalKg),
            status: pool?.status ?? 'terbuka',
            po: pool?.po,
          };
        });
      return { ok: true, status: 200, data: list };
    }
    const list: AdminPoolingView[] = db.katalog.map((kat) => {
      const pool = db.pooling.find((p) => p.katalogId === kat.id);
      const totalKg = pool ? pool.kontribusi.reduce((a, b) => a + b.kg, 0) : 0;
      const supplier = userMap.get(kat.supplierId);
      return {
        id: pool?.id ?? `pool-${kat.id}`,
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
        jumlahPeserta: pool ? new Set(pool.kontribusi.map((c) => c.umkmId)).size : 0,
        status: pool?.status ?? 'terbuka',
        po: pool?.po,
      };
    });
    return { ok: true, status: 200, data: list };
  }

  const joinMatch = path.match(/^\/api\/pooling\/([^/]+)\/join$/);
  if (joinMatch && method === 'POST') {
    if (user.role !== 'umkm') {
      return { ok: false, status: 403, message: 'Hanya UMKM yang berhak bergabung ke patungan kuota.' };
    }
    const kg = Number(body.kg);
    if (!Number.isInteger(kg) || kg < 1) {
      return { ok: false, status: 400, message: 'Jumlah patungan harus bilangan bulat minimal 1 kg.' };
    }
    const kat = db.katalog.find((k) => k.id === joinMatch[1]);
    if (!kat || kat.status !== 'approved') {
      return { ok: false, status: 400, message: 'Katalog tidak tersedia untuk patungan.' };
    }
    let pool = db.pooling.find((p) => p.katalogId === kat.id);
    if (!pool) {
      pool = { id: `pool-${kat.id}`, katalogId: kat.id, status: 'terbuka', kontribusi: [] };
      db.pooling.push(pool);
    }
    const currentTotal = pool.kontribusi.reduce((a, b) => a + b.kg, 0);
    const sisa = kat.minKuotaKg - currentTotal;
    if (pool.status !== 'terbuka' || kg > sisa) {
      return { ok: false, status: 400, message: `Permintaan melebihi sisa kuota (${sisa} kg).` };
    }
    pool.kontribusi.push({ umkmId: user.id, kg, waktu: new Date().toISOString() });
    const newTotal = currentTotal + kg;
    if (newTotal >= kat.minKuotaKg) pool.status = 'penuh';
    saveStaticDb(db);
    return {
      ok: true,
      status: 200,
      message:
        pool.status === 'penuh'
          ? `Berhasil bergabung ${kg} kg. KUOTA PENUH (${newTotal}/${kat.minKuotaKg} kg) — harga grosir kini berlaku!`
          : `Berhasil bergabung ${kg} kg ke patungan ${kat.namaBahan}.`,
      data: {
        id: pool.id,
        katalogId: kat.id,
        namaBahan: kat.namaBahan,
        hargaPasarPerKg: kat.hargaPasarPerKg,
        hargaGrosirPerKg: kat.hargaGrosirPerKg,
        minKuotaKg: kat.minKuotaKg,
        totalKg: newTotal,
        sisaKg: Math.max(0, kat.minKuotaKg - newTotal),
        kontribusiSaya: pool.kontribusi.filter((c) => c.umkmId === user.id).reduce((a, b) => a + b.kg, 0),
        status: pool.status,
      },
    };
  }

  const issuePoMatch = path.match(/^\/api\/pooling\/([^/]+)\/issue-po$/);
  if (issuePoMatch && method === 'POST') {
    if (user.role !== 'admin') {
      return { ok: false, status: 403, message: 'Hanya Admin yang berhak menerbitkan Purchase Order.' };
    }
    if (body.transferVerified !== true) {
      return { ok: false, status: 400, message: 'Konfirmasi transfer wajib dicentang.' };
    }
    const kat = db.katalog.find((k) => k.id === issuePoMatch[1]);
    const pool = db.pooling.find((p) => p.katalogId === issuePoMatch[1]);
    if (!kat || !pool || pool.status !== 'penuh') {
      return { ok: false, status: 400, message: 'PO hanya dapat diterbitkan saat kuota penuh.' };
    }
    const totalKg = pool.kontribusi.reduce((a, b) => a + b.kg, 0);
    const supplier = userMap.get(kat.supplierId);
    const payload: PurchaseOrderPayload = {
      idPo: `PO-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      supplierId: kat.supplierId,
      namaBahan: kat.namaBahan,
      totalKg,
      hargaGrosirPerKg: kat.hargaGrosirPerKg,
      timestamp: new Date().toISOString(),
    };
    const signature = await signWithWebCrypto(db, payload);
    const po: PurchaseOrder = {
      ...payload,
      signature,
      supplierNama: supplier?.nama ?? 'Supplier Lokal',
      supplierWhatsapp: supplier?.whatsapp,
    };
    pool.po = po;
    pool.status = 'po_terbit';
    saveStaticDb(db);
    return { ok: true, status: 201, message: `Purchase Order ${po.idPo} berhasil diterbitkan.`, data: po };
  }

  if (path === '/api/po' && method === 'GET') {
    if (user.role === 'umkm') {
      return { ok: false, status: 403, message: 'Daftar PO hanya untuk Admin dan Supplier.' };
    }
    const allPos = db.pooling.filter((p) => Boolean(p.po)).map((p) => p.po!);
    return {
      ok: true,
      status: 200,
      data: user.role === 'admin' ? allPos : allPos.filter((po) => po.supplierId === user.id),
    };
  }

  return { ok: false, status: 404, message: 'Endpoint tidak ditemukan.' };
}

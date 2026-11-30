import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AdminPoolingView,
  BahanResep,
  Katalog,
  PurchaseOrder,
  PurchaseOrderPayload,
  Resep,
  Role,
  SupplierPoolingView,
  UmkmPoolingView,
  User,
} from '../../shared/types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const ADMIN_EMAIL = 'karyamawan@gmail.com';

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  return clean.slice(0, 128) || `id-${Date.now()}`;
}

async function computeIntegritySignature(payload: PurchaseOrderPayload): Promise<string> {
  const serialized = JSON.stringify([
    payload.idPo,
    payload.supplierId,
    payload.namaBahan,
    payload.totalKg,
    payload.hargaGrosirPerKg,
    payload.timestamp,
  ]);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(serialized)
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function fetchFirebaseUserProfile(uid: string): Promise<User | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: String(d.uid),
      nama: String(d.nama),
      role: d.role as Role,
      kota: String(d.kota),
      whatsapp: typeof d.whatsapp === 'string' ? d.whatsapp : undefined,
      tagline:
        d.role === 'admin'
          ? 'Admin Platform (Firestore)'
          : d.role === 'supplier'
            ? 'Supplier Lokal (Firestore)'
            : 'UMKM Terdaftar (Firestore)',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFirebaseUserProfile(params: {
  uid: string;
  email: string;
  nama: string;
  role: Role;
  kota: string;
  whatsapp?: string;
}): Promise<User> {
  const nama = params.nama.trim().slice(0, 60);
  const kota = (params.kota.trim() || 'Indonesia').slice(0, 40);
  const cleanWa = params.whatsapp ? params.whatsapp.replace(/\D/g, '').slice(0, 20) : '';
  const isDefaultAdmin = params.email.toLowerCase() === ADMIN_EMAIL;
  const safeRole: Role =
    params.role === 'admin' && !isDefaultAdmin ? 'umkm' : params.role;

  const userRef = doc(db, 'users', params.uid);
  const path = `users/${params.uid}`;

  try {
    const existingSnap = await getDoc(userRef);
    const payload: Record<string, unknown> = {
      uid: params.uid,
      nama,
      role: safeRole,
      kota,
      updatedAt: serverTimestamp(),
    };
    if (safeRole === 'supplier' && cleanWa.length >= 8) {
      payload.whatsapp = cleanWa;
    }

    if (!existingSnap.exists()) {
      payload.createdAt = serverTimestamp();
      const batch = writeBatch(db);
      batch.set(userRef, payload);
      if (safeRole === 'admin' && isDefaultAdmin) {
        batch.set(doc(db, 'admins', params.uid), {
          uid: params.uid,
          email: params.email.slice(0, 160),
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      await updateDoc(userRef, {
        nama,
        kota,
        ...(safeRole === 'supplier' && cleanWa.length >= 8 ? { whatsapp: cleanWa } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: params.uid,
      nama,
      role: safeRole,
      kota,
      whatsapp: safeRole === 'supplier' && cleanWa.length >= 8 ? cleanWa : undefined,
      tagline:
        safeRole === 'admin'
          ? 'Admin Platform (Firestore)'
          : safeRole === 'supplier'
            ? 'Supplier Lokal (Firestore)'
            : 'UMKM Terdaftar (Firestore)',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedFirestoreInitialData(adminUser: User): Promise<{
  ok: boolean;
  message: string;
}> {
  if (adminUser.role !== 'admin') {
    return { ok: false, message: 'Hanya Admin yang dapat mengisi data awal ke Firestore.' };
  }

  try {
    const sampleKatalog = [
      {
        id: 'kat-1',
        supplierNama: 'Koperasi Kopi Nusantara',
        namaBahan: 'Biji Kopi Lokal',
        hargaPasarPerKg: 120000,
        hargaGrosirPerKg: 88000,
        minKuotaKg: 50,
        status: 'approved' as const,
        poolTotalKg: 40,
        poolStatus: 'terbuka' as const,
      },
      {
        id: 'kat-2',
        supplierNama: 'Sentra Gula Aren Lokal',
        namaBahan: 'Gula Aren Organik Bubuk',
        hargaPasarPerKg: 48000,
        hargaGrosirPerKg: 34000,
        minKuotaKg: 40,
        status: 'approved' as const,
        poolTotalKg: 15,
        poolStatus: 'terbuka' as const,
      },
      {
        id: 'kat-3',
        supplierNama: 'Sentra Susu Lokal',
        namaBahan: 'Susu Bubuk Full Cream Lokal',
        hargaPasarPerKg: 95000,
        hargaGrosirPerKg: 72000,
        minKuotaKg: 30,
        status: 'pending' as const,
      },
      {
        id: 'kat-4',
        supplierNama: 'Koperasi Kopi Nusantara',
        namaBahan: 'Biji Kakao Fermentasi Grade A',
        hargaPasarPerKg: 110000,
        hargaGrosirPerKg: 82000,
        minKuotaKg: 25,
        status: 'approved' as const,
        poolTotalKg: 10,
        poolStatus: 'terbuka' as const,
      },
      {
        id: 'kat-5',
        supplierNama: 'Koperasi Kopi Nusantara',
        namaBahan: 'Kemasan Standing Pouch Craft 250g',
        hargaPasarPerKg: 65000,
        hargaGrosirPerKg: 46000,
        minKuotaKg: 60,
        status: 'approved' as const,
        poolTotalKg: 60,
        poolStatus: 'penuh' as const,
      },
      {
        id: 'kat-6',
        supplierNama: 'Sentra Gula Aren Lokal',
        namaBahan: 'Krimer Nabati Premium Lokal',
        hargaPasarPerKg: 58000,
        hargaGrosirPerKg: 42000,
        minKuotaKg: 40,
        status: 'approved' as const,
        poolTotalKg: 40,
        poolStatus: 'po_terbit' as const,
      },
      {
        id: 'kat-7',
        supplierNama: 'Koperasi Kopi Nusantara',
        namaBahan: 'Sirup Karamel Artisan Lokal',
        hargaPasarPerKg: 78000,
        hargaGrosirPerKg: 56000,
        minKuotaKg: 20,
        status: 'pending' as const,
      },
    ];

    const existingSnaps = await Promise.all(
      sampleKatalog.map((item) => getDoc(doc(db, 'katalog', item.id)))
    );
    const missingItems = sampleKatalog.filter((_, idx) => !existingSnaps[idx].exists());

    let seededCount = 0;
    if (missingItems.length > 0) {
      const batch1 = writeBatch(db);
      for (const item of missingItems) {
        batch1.set(doc(db, 'katalog', item.id), {
          id: item.id,
          supplierId: adminUser.id,
          supplierNama: item.supplierNama,
          namaBahan: item.namaBahan,
          hargaPasarPerKg: item.hargaPasarPerKg,
          hargaGrosirPerKg: item.hargaGrosirPerKg,
          minKuotaKg: item.minKuotaKg,
          status: item.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (item.status === 'approved' && item.poolStatus !== undefined) {
          batch1.set(doc(db, 'pooling', item.id), {
            katalogId: item.id,
            supplierId: adminUser.id,
            supplierNama: item.supplierNama,
            namaBahan: item.namaBahan,
            hargaPasarPerKg: item.hargaPasarPerKg,
            hargaGrosirPerKg: item.hargaGrosirPerKg,
            minKuotaKg: item.minKuotaKg,
            totalKg: item.poolTotalKg ?? 0,
            status: item.poolStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch1.commit();
      seededCount += missingItems.length;
    }

    // Batch 2: create sample PO only after pooling/kat-6 exists
    const poRef = doc(db, 'purchase_orders', 'PO-2026-DEMO01');
    const poSnap = await getDoc(poRef);
    const pool6Snap = await getDoc(doc(db, 'pooling', 'kat-6'));
    if (!poSnap.exists() && pool6Snap.exists() && pool6Snap.data().status === 'po_terbit') {
      const poPayload: PurchaseOrderPayload = {
        idPo: 'PO-2026-DEMO01',
        supplierId: adminUser.id,
        namaBahan: 'Krimer Nabati Premium Lokal',
        totalKg: 40,
        hargaGrosirPerKg: 42000,
        timestamp: '2026-11-29T15:00:00.000Z',
      };
      const signature = await computeIntegritySignature(poPayload);
      await setDoc(poRef, {
        ...poPayload,
        katalogId: 'kat-6',
        supplierNama: 'Sentra Gula Aren Lokal',
        signature,
        createdAt: serverTimestamp(),
      });
      seededCount += 1;
    }

    if (seededCount === 0) {
      return { ok: true, message: 'Seluruh data contoh katalog, kuota, dan PO sudah lengkap di Firestore.' };
    }
    return {
      ok: true,
      message: 'Data contoh lengkap (katalog approved & pending, kuota terbuka/penuh, dan PO) berhasil disimpan ke Cloud Firestore.',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'katalog');
  }
}

export async function seedUmkmDummyResep(user: User): Promise<{ ok: boolean; message: string }> {
  if (user.role !== 'umkm') {
    return { ok: false, message: 'Hanya akun UMKM yang dapat mengisi contoh resep.' };
  }

  try {
    const uidPrefix = sanitizeId(user.id.slice(0, 12));
    const samples = [
      {
        id: sanitizeId(`resep-${uidPrefix}-kopi`),
        namaProduk: 'Es Kopi Susu Gula Aren (Batch 100 Cup)',
        jumlahUnit: 100,
        hargaJualPerUnit: 18000,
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
        id: sanitizeId(`resep-${uidPrefix}-cokelat`),
        namaProduk: 'Es Cokelat Kopi Signature (Batch 80 Cup)',
        jumlahUnit: 80,
        hargaJualPerUnit: 22000,
        bahan: [
          {
            id: 'b-4',
            nama: 'Biji Kakao Fermentasi Grade A',
            takaranGram: 1600,
            hargaEceranPerKg: 110000,
            katalogId: 'kat-4',
          },
          {
            id: 'b-5',
            nama: 'Krimer Nabati Premium Lokal',
            takaranGram: 2400,
            hargaEceranPerKg: 58000,
            katalogId: 'kat-6',
          },
          {
            id: 'b-6',
            nama: 'Biji Kopi Lokal',
            takaranGram: 1200,
            hargaEceranPerKg: 120000,
            katalogId: 'kat-1',
          },
        ],
      },
    ];

    const batch = writeBatch(db);
    for (const item of samples) {
      batch.set(doc(db, 'resep', item.id), {
        id: item.id,
        umkmId: user.id,
        namaProduk: item.namaProduk,
        jumlahUnit: item.jumlahUnit,
        hargaJualPerUnit: item.hargaJualPerUnit,
        bahan: item.bahan,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { ok: true, message: '2 contoh resep UMKM berhasil disimpan ke Cloud Firestore.' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'resep');
  }
}

export async function seedSupplierDummyKatalog(user: User): Promise<{ ok: boolean; message: string }> {
  if (user.role !== 'supplier') {
    return { ok: false, message: 'Hanya akun Supplier yang dapat mengisi contoh katalog.' };
  }

  try {
    const uidPrefix = sanitizeId(user.id.slice(0, 12));
    const samples = [
      {
        id: sanitizeId(`kat-${uidPrefix}-mocaf`),
        namaBahan: 'Tepung Mocaf Lokal Organik',
        hargaPasarPerKg: 32000,
        hargaGrosirPerKg: 23000,
        minKuotaKg: 50,
      },
      {
        id: sanitizeId(`kat-${uidPrefix}-vanila`),
        namaBahan: 'Pasta Vanila Nusantara Grade A',
        hargaPasarPerKg: 145000,
        hargaGrosirPerKg: 112000,
        minKuotaKg: 20,
      },
    ];

    const batch = writeBatch(db);
    for (const item of samples) {
      batch.set(doc(db, 'katalog', item.id), {
        id: item.id,
        supplierId: user.id,
        supplierNama: user.nama.slice(0, 60),
        namaBahan: item.namaBahan,
        hargaPasarPerKg: item.hargaPasarPerKg,
        hargaGrosirPerKg: item.hargaGrosirPerKg,
        minKuotaKg: item.minKuotaKg,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return {
      ok: true,
      message: '2 contoh katalog supplier berhasil diajukan ke Firestore (menunggu kurasi Admin).',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'katalog');
  }
}

export async function handleFirestoreApiRequest(
  url: string,
  options: RequestInit = {}
): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  data?: unknown;
  user?: unknown;
  valid?: boolean;
}> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser) {
    return { ok: false, status: 401, message: 'Silakan masuk dengan akun Google Anda.' };
  }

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

  if (path === '/api/auth/logout' && method === 'POST') {
    await auth.signOut();
    return { ok: true, status: 200, message: 'Berhasil keluar dari sesi Google.' };
  }

  const user = await fetchFirebaseUserProfile(firebaseUser.uid);
  if (!user) {
    return { ok: false, status: 401, message: 'Profil pengguna belum dilengkapi.' };
  }

  if (path === '/api/auth/session' && method === 'GET') {
    return { ok: true, status: 200, user };
  }

  // Katalog endpoints
  if (path === '/api/katalog' && method === 'GET') {
    try {
      const colRef = collection(db, 'katalog');
      const q =
        user.role === 'admin'
          ? query(colRef)
          : user.role === 'supplier'
            ? query(colRef, where('supplierId', '==', user.id))
            : query(colRef, where('status', '==', 'approved'));

      const snap = await getDocs(q);
      const items: Katalog[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: String(x.id),
          supplierId: String(x.supplierId),
          supplierNama: String(x.supplierNama),
          namaBahan: String(x.namaBahan),
          hargaPasarPerKg: Number(x.hargaPasarPerKg),
          hargaGrosirPerKg: Number(x.hargaGrosirPerKg),
          minKuotaKg: Number(x.minKuotaKg),
          status: x.status as Katalog['status'],
        };
      });
      return { ok: true, status: 200, data: items };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'katalog');
    }
  }

  if (path === '/api/katalog' && method === 'POST') {
    if (user.role !== 'supplier') {
      return { ok: false, status: 403, message: 'Hanya Supplier yang berhak menambahkan katalog bahan.' };
    }
    const namaBahan = typeof body.namaBahan === 'string' ? body.namaBahan.trim().slice(0, 80) : '';
    const hargaPasarPerKg = Number(body.hargaPasarPerKg);
    const hargaGrosirPerKg = Number(body.hargaGrosirPerKg);
    const minKuotaKg = Number(body.minKuotaKg);

    if (
      namaBahan.length < 2 ||
      !Number.isInteger(hargaPasarPerKg) ||
      hargaPasarPerKg <= 0 ||
      !Number.isInteger(hargaGrosirPerKg) ||
      hargaGrosirPerKg <= 0 ||
      !Number.isInteger(minKuotaKg) ||
      minKuotaKg < 1
    ) {
      return { ok: false, status: 400, message: 'Data katalog harus lengkap dan bilangan bulat positif.' };
    }
    if (hargaGrosirPerKg >= hargaPasarPerKg) {
      return { ok: false, status: 400, message: 'Harga grosir harus lebih rendah daripada harga pasar.' };
    }

    const id = sanitizeId(`kat-${crypto.randomUUID().slice(0, 8)}`);
    try {
      await setDoc(doc(db, 'katalog', id), {
        id,
        supplierId: user.id,
        supplierNama: user.nama.slice(0, 60),
        namaBahan,
        hargaPasarPerKg,
        hargaGrosirPerKg,
        minKuotaKg,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        status: 201,
        message: 'Katalog berhasil disimpan ke Firestore dan menunggu persetujuan Admin.',
        data: {
          id,
          supplierId: user.id,
          supplierNama: user.nama,
          namaBahan,
          hargaPasarPerKg,
          hargaGrosirPerKg,
          minKuotaKg,
          status: 'pending',
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `katalog/${id}`);
    }
  }

  const approveMatch = path.match(/^\/api\/katalog\/([^/]+)\/approve$/);
  if (approveMatch && method === 'POST') {
    if (user.role !== 'admin') {
      return { ok: false, status: 403, message: 'Hanya Admin yang berhak menyetujui katalog' };
    }
    const katalogId = sanitizeId(approveMatch[1]);
    try {
      const katRef = doc(db, 'katalog', katalogId);
      const katSnap = await getDoc(katRef);
      if (!katSnap.exists()) {
        return { ok: false, status: 404, message: 'Katalog tidak ditemukan.' };
      }
      const katData = katSnap.data();
      const batch = writeBatch(db);
      batch.update(katRef, { status: 'approved', updatedAt: serverTimestamp() });
      const poolRef = doc(db, 'pooling', katalogId);
      const poolSnap = await getDoc(poolRef);
      if (!poolSnap.exists()) {
        batch.set(poolRef, {
          katalogId,
          supplierId: katData.supplierId,
          supplierNama: katData.supplierNama,
          namaBahan: katData.namaBahan,
          hargaPasarPerKg: katData.hargaPasarPerKg,
          hargaGrosirPerKg: katData.hargaGrosirPerKg,
          minKuotaKg: katData.minKuotaKg,
          totalKg: 0,
          status: 'terbuka',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return {
        ok: true,
        status: 200,
        message: `Katalog "${String(katData.namaBahan)}" disetujui di Firestore.`,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `katalog/${katalogId}`);
    }
  }

  // Resep endpoints
  if (path === '/api/resep' && method === 'GET') {
    if (user.role !== 'umkm') {
      return { ok: false, status: 403, message: 'Resep hanya dapat diakses oleh UMKM pemiliknya.' };
    }
    try {
      const q = query(collection(db, 'resep'), where('umkmId', '==', user.id));
      const snap = await getDocs(q);
      const items: Resep[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: String(x.id),
          umkmId: String(x.umkmId),
          namaProduk: String(x.namaProduk),
          jumlahUnit: Number(x.jumlahUnit),
          hargaJualPerUnit: Number(x.hargaJualPerUnit),
          bahan: Array.isArray(x.bahan) ? (x.bahan as BahanResep[]) : [],
          updatedAt: new Date().toISOString(),
        };
      });
      return { ok: true, status: 200, data: items };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'resep');
    }
  }

  if (
    (path === '/api/resep' && method === 'POST') ||
    (path.startsWith('/api/resep/') && method === 'PUT')
  ) {
    if (user.role !== 'umkm') {
      return { ok: false, status: 403, message: 'Hanya UMKM yang dapat menyimpan resep.' };
    }
    const namaProduk = typeof body.namaProduk === 'string' ? body.namaProduk.trim().slice(0, 100) : '';
    const jumlahUnit = Number(body.jumlahUnit);
    const hargaJualPerUnit = Number(body.hargaJualPerUnit);
    const rawBahan = Array.isArray(body.bahan) ? (body.bahan as BahanResep[]).slice(0, 30) : [];

    if (
      namaProduk.length < 2 ||
      !Number.isInteger(jumlahUnit) ||
      jumlahUnit < 1 ||
      !Number.isInteger(hargaJualPerUnit) ||
      hargaJualPerUnit < 0 ||
      rawBahan.length === 0
    ) {
      return { ok: false, status: 400, message: 'Lengkapi nama produk, jumlah unit >= 1, dan minimal 1 bahan.' };
    }

    const sanitizedBahan: BahanResep[] = rawBahan.map((b) => ({
      id: String(b.id || `b-${Math.random().toString(36).slice(2, 7)}`),
      nama: String(b.nama || 'Bahan').trim().slice(0, 80) || 'Bahan',
      takaranGram: Math.max(1, Math.round(Number(b.takaranGram) || 1)),
      hargaEceranPerKg: Math.max(0, Math.round(Number(b.hargaEceranPerKg) || 0)),
      ...(b.katalogId ? { katalogId: String(b.katalogId) } : {}),
    }));

    const id =
      method === 'PUT'
        ? sanitizeId(path.replace('/api/resep/', ''))
        : sanitizeId(`resep-${crypto.randomUUID().slice(0, 8)}`);

    try {
      const ref = doc(db, 'resep', id);
      if (method === 'PUT') {
        await updateDoc(ref, {
          namaProduk,
          jumlahUnit,
          hargaJualPerUnit,
          bahan: sanitizedBahan,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id,
          umkmId: user.id,
          namaProduk,
          jumlahUnit,
          hargaJualPerUnit,
          bahan: sanitizedBahan,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return {
        ok: true,
        status: method === 'PUT' ? 200 : 201,
        message: 'Resep berhasil disimpan ke Firestore secara privat.',
        data: {
          id,
          umkmId: user.id,
          namaProduk,
          jumlahUnit,
          hargaJualPerUnit,
          bahan: sanitizedBahan,
          updatedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `resep/${id}`);
    }
  }

  // Pooling endpoints
  if (path === '/api/pooling' && method === 'GET') {
    try {
      const snap = await getDocs(collection(db, 'pooling'));
      if (user.role === 'umkm') {
        const views: UmkmPoolingView[] = await Promise.all(
          snap.docs.map(async (d) => {
            const p = d.data();
            let kontribusiSaya = 0;
            try {
              const kSnap = await getDoc(doc(db, 'pooling', String(p.katalogId), 'kontribusi', user.id));
              if (kSnap.exists()) {
                kontribusiSaya = Number(kSnap.data().kg) || 0;
              }
            } catch {
              kontribusiSaya = 0;
            }
            const minKuotaKg = Number(p.minKuotaKg);
            const totalKg = Number(p.totalKg);
            return {
              id: String(p.katalogId),
              katalogId: String(p.katalogId),
              namaBahan: String(p.namaBahan),
              hargaPasarPerKg: Number(p.hargaPasarPerKg),
              hargaGrosirPerKg: Number(p.hargaGrosirPerKg),
              minKuotaKg,
              totalKg,
              sisaKg: Math.max(0, minKuotaKg - totalKg),
              kontribusiSaya,
              status: p.status as UmkmPoolingView['status'],
            };
          })
        );
        return { ok: true, status: 200, data: views };
      }

      if (user.role === 'supplier') {
        const poSnap = await getDocs(
          query(collection(db, 'purchase_orders'), where('supplierId', '==', user.id))
        );
        const poByKatalog = new Map<string, PurchaseOrder>();
        for (const d of poSnap.docs) {
          const x = d.data();
          if (typeof x.katalogId === 'string') {
            poByKatalog.set(x.katalogId, {
              idPo: String(x.idPo),
              supplierId: String(x.supplierId),
              supplierNama: String(x.supplierNama),
              supplierWhatsapp: typeof x.supplierWhatsapp === 'string' ? x.supplierWhatsapp : undefined,
              namaBahan: String(x.namaBahan),
              totalKg: Number(x.totalKg),
              hargaGrosirPerKg: Number(x.hargaGrosirPerKg),
              timestamp: String(x.timestamp),
              signature: String(x.signature),
            });
          }
        }
        const views: SupplierPoolingView[] = snap.docs
          .filter((d) => d.data().supplierId === user.id)
          .map((d) => {
            const p = d.data();
            const minKuotaKg = Number(p.minKuotaKg);
            const totalKg = Number(p.totalKg);
            return {
              id: String(p.katalogId),
              katalogId: String(p.katalogId),
              namaBahan: String(p.namaBahan),
              hargaPasarPerKg: Number(p.hargaPasarPerKg),
              hargaGrosirPerKg: Number(p.hargaGrosirPerKg),
              minKuotaKg,
              totalKg,
              sisaKg: Math.max(0, minKuotaKg - totalKg),
              status: p.status as SupplierPoolingView['status'],
              po: poByKatalog.get(String(p.katalogId)),
            };
          });
        return { ok: true, status: 200, data: views };
      }

      const poSnap = await getDocs(collection(db, 'purchase_orders'));
      const poByKatalog = new Map<string, PurchaseOrder>();
      for (const d of poSnap.docs) {
        const x = d.data();
        if (typeof x.katalogId === 'string') {
          poByKatalog.set(x.katalogId, {
            idPo: String(x.idPo),
            supplierId: String(x.supplierId),
            supplierNama: String(x.supplierNama),
            supplierWhatsapp: typeof x.supplierWhatsapp === 'string' ? x.supplierWhatsapp : undefined,
            namaBahan: String(x.namaBahan),
            totalKg: Number(x.totalKg),
            hargaGrosirPerKg: Number(x.hargaGrosirPerKg),
            timestamp: String(x.timestamp),
            signature: String(x.signature),
          });
        }
      }

      const views: AdminPoolingView[] = snap.docs.map((d) => {
        const p = d.data();
        const minKuotaKg = Number(p.minKuotaKg);
        const totalKg = Number(p.totalKg);
        return {
          id: String(p.katalogId),
          katalogId: String(p.katalogId),
          supplierId: String(p.supplierId),
          supplierNama: String(p.supplierNama),
          namaBahan: String(p.namaBahan),
          hargaPasarPerKg: Number(p.hargaPasarPerKg),
          hargaGrosirPerKg: Number(p.hargaGrosirPerKg),
          minKuotaKg,
          totalKg,
          sisaKg: Math.max(0, minKuotaKg - totalKg),
          jumlahPeserta: totalKg > 0 ? 1 : 0,
          status: p.status as AdminPoolingView['status'],
          po: poByKatalog.get(String(p.katalogId)),
        };
      });
      return { ok: true, status: 200, data: views };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'pooling');
    }
  }

  const joinMatch = path.match(/^\/api\/pooling\/([^/]+)\/join$/);
  if (joinMatch && method === 'POST') {
    if (user.role !== 'umkm') {
      return { ok: false, status: 403, message: 'Hanya UMKM yang dapat bergabung ke patungan kuota.' };
    }
    const kg = Number(body.kg);
    if (!Number.isInteger(kg) || kg < 1) {
      return { ok: false, status: 400, message: 'Jumlah patungan harus bilangan bulat minimal 1 kg.' };
    }
    const katalogId = sanitizeId(joinMatch[1]);
    try {
      const result = await runTransaction(db, async (tx) => {
        const poolRef = doc(db, 'pooling', katalogId);
        const kontribRef = doc(db, 'pooling', katalogId, 'kontribusi', user.id);

        const poolSnap = await tx.get(poolRef);
        if (!poolSnap.exists()) {
          throw new Error('POOL_NOT_FOUND');
        }
        const pool = poolSnap.data();
        if (pool.status !== 'terbuka') {
          throw new Error('POOL_CLOSED');
        }
        const currentTotal = Number(pool.totalKg);
        const minKuotaKg = Number(pool.minKuotaKg);
        const sisa = minKuotaKg - currentTotal;
        if (kg > sisa) {
          throw new Error(`POOL_EXCEEDED:${sisa}`);
        }

        const kontribSnap = await tx.get(kontribRef);
        const prevKontrib = kontribSnap.exists() ? Number(kontribSnap.data().kg) || 0 : 0;
        const newKontrib = prevKontrib + kg;
        const newTotal = currentTotal + kg;
        const newStatus = newTotal >= minKuotaKg ? 'penuh' : 'terbuka';

        tx.update(poolRef, {
          totalKg: newTotal,
          status: newStatus,
          updatedAt: serverTimestamp(),
        });

        if (kontribSnap.exists()) {
          tx.update(kontribRef, {
            kg: newKontrib,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(kontribRef, {
            umkmId: user.id,
            katalogId,
            kg: newKontrib,
            updatedAt: serverTimestamp(),
          });
        }

        return {
          id: katalogId,
          katalogId,
          namaBahan: String(pool.namaBahan),
          hargaPasarPerKg: Number(pool.hargaPasarPerKg),
          hargaGrosirPerKg: Number(pool.hargaGrosirPerKg),
          minKuotaKg,
          totalKg: newTotal,
          sisaKg: Math.max(0, minKuotaKg - newTotal),
          kontribusiSaya: newKontrib,
          status: newStatus,
        };
      });

      return {
        ok: true,
        status: 200,
        message:
          result.status === 'penuh'
            ? `Berhasil bergabung ${kg} kg. KUOTA PENUH (${result.totalKg}/${result.minKuotaKg} kg)!`
            : `Berhasil bergabung ${kg} kg ke patungan ${result.namaBahan}.`,
        data: result,
      };
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === 'POOL_NOT_FOUND') {
          return { ok: false, status: 404, message: 'Data patungan kuota tidak ditemukan.' };
        }
        if (error.message === 'POOL_CLOSED') {
          return { ok: false, status: 400, message: 'Kuota katalog ini sudah penuh atau sudah diterbitkan PO.' };
        }
        if (error.message.startsWith('POOL_EXCEEDED:')) {
          const sisa = error.message.split(':')[1];
          return { ok: false, status: 400, message: `Permintaan melebihi sisa kuota (${sisa} kg).` };
        }
      }
      handleFirestoreError(error, OperationType.WRITE, `pooling/${katalogId}`);
    }
  }

  const issuePoMatch = path.match(/^\/api\/pooling\/([^/]+)\/issue-po$/);
  if (issuePoMatch && method === 'POST') {
    if (user.role !== 'admin') {
      return { ok: false, status: 403, message: 'Hanya Admin yang berhak menerbitkan Purchase Order.' };
    }
    if (body.transferVerified !== true) {
      return { ok: false, status: 400, message: 'Konfirmasi bahwa transfer telah diverifikasi wajib dicentang.' };
    }
    const katalogId = sanitizeId(issuePoMatch[1]);
    try {
      const poolRef = doc(db, 'pooling', katalogId);
      const poolSnap = await getDoc(poolRef);
      if (!poolSnap.exists()) {
        return { ok: false, status: 404, message: 'Data pooling tidak ditemukan.' };
      }
      const p = poolSnap.data();
      if (p.status !== 'penuh') {
        return { ok: false, status: 400, message: 'PO hanya dapat diterbitkan saat kuota penuh.' };
      }

      const idPo = sanitizeId(`PO-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`);
      const timestamp = new Date().toISOString();
      const payload: PurchaseOrderPayload = {
        idPo,
        supplierId: String(p.supplierId),
        namaBahan: String(p.namaBahan),
        totalKg: Number(p.totalKg),
        hargaGrosirPerKg: Number(p.hargaGrosirPerKg),
        timestamp,
      };
      const signature = await computeIntegritySignature(payload);

      const batch = writeBatch(db);
      batch.set(doc(db, 'purchase_orders', idPo), {
        ...payload,
        katalogId,
        supplierNama: String(p.supplierNama).slice(0, 60),
        signature,
        createdAt: serverTimestamp(),
      });
      batch.update(poolRef, {
        status: 'po_terbit',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        ok: true,
        status: 201,
        message: `Purchase Order ${idPo} berhasil diterbitkan dan disimpan ke Firestore.`,
        data: { ...payload, signature, supplierNama: String(p.supplierNama) },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `purchase_orders`);
    }
  }

  if (path === '/api/po' && method === 'GET') {
    if (user.role === 'umkm') {
      return { ok: false, status: 403, message: 'Daftar PO hanya untuk Admin dan Supplier.' };
    }
    try {
      const colRef = collection(db, 'purchase_orders');
      const q =
        user.role === 'admin'
          ? query(colRef)
          : query(colRef, where('supplierId', '==', user.id));
      const snap = await getDocs(q);
      const pos: PurchaseOrder[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          idPo: String(x.idPo),
          supplierId: String(x.supplierId),
          supplierNama: String(x.supplierNama),
          supplierWhatsapp: typeof x.supplierWhatsapp === 'string' ? x.supplierWhatsapp : undefined,
          namaBahan: String(x.namaBahan),
          totalKg: Number(x.totalKg),
          hargaGrosirPerKg: Number(x.hargaGrosirPerKg),
          timestamp: String(x.timestamp),
          signature: String(x.signature),
        };
      });
      return { ok: true, status: 200, data: pos };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'purchase_orders');
    }
  }

  return { ok: false, status: 404, message: 'Operasi Firestore tidak dikenali.' };
}

export async function verifyFirestorePoIntegrity(
  payload: PurchaseOrderPayload,
  signature: string
): Promise<boolean> {
  if (!/^[0-9a-fA-F]{64}$/.test(signature)) {
    return false;
  }
  const expected = await computeIntegritySignature(payload);
  return expected.toLowerCase() === signature.toLowerCase();
}

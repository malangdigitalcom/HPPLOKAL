# Arsitektur Sistem: LokalHPP

Dokumen terkait: [PRD.md](PRD.md) · [SECURITY.md](SECURITY.md) · [USER-STORIES.md](USER-STORIES.md)

## 1. Gambaran Umum

LokalHPP memakai pendekatan **Server-First** dengan **Next.js 16 (App Router)**. Fase 1 berjalan tanpa database eksternal, tetapi batas keamanannya dibuat seperti sistem yang sudah memakai database.

```text
+------------------------------------------------------------------+
| CLIENT / BROWSER (tidak dipercaya)                               |
| Landing (/)  ->  Login (/login)  ->  Dasbor (/dashboard/{peran}) |
+---------------------------------+--------------------------------+
                                  |
                                  v
+------------------------------------------------------------------+
| NEXT.JS SERVER                                                   |
| proxy.ts            : redirect awal untuk /dashboard/*           |
| Server Actions      : dipakai UI                                 |
| Route Handlers      : uji keamanan (HTTP 403) & verifikasi PO    |
|            |                                                     |
|            v                                                     |
| Services            : validasi input, RBAC, cek kepemilikan      |
|            |                                                     |
|            v                                                     |
| Store | Session | Signature HMAC | Security Log                  |
+------------------------------------------------------------------+
```

## 2. Keputusan Arsitektur

| Keputusan | Alasan |
| :--- | :--- |
| `proxy.ts`, bukan `middleware.ts` | Next.js 16 mengganti nama konvensi ini; `middleware` sudah deprecated |
| `proxy.ts` hanya lapisan pertama | Setiap halaman, action, dan handler tetap memeriksa sesi sendiri. Server Action dapat dipanggil langsung lewat request |
| Aturan bisnis dan RBAC ada di `services/` | Server Actions dan Route Handlers memakai pemeriksaan yang sama, tanpa duplikasi |
| Server Action mengembalikan `{ ok: false, status: 403, message }` | Nilai `status` ini bagian dari isi respons, bukan status HTTP |
| Route Handler mengembalikan HTTP `403` asli | Status terlihat di tab Network saat demo |
| Tidak memakai `forbidden()` | Fitur ini masih eksperimental (perlu flag `authInterrupts`) |
| Store bersifat `async` | Memudahkan penggantian ke Supabase di Fase 2 |

## 3. Struktur Direktori

```text
Aplikasi-HPP/
├── doc/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── SECURITY.md
│   └── USER-STORIES.md
├── .env.example                  # Nama variabel tanpa nilai
├── .env.local                    # Rahasia server, tidak di-commit
└── src/
    ├── proxy.ts                  # Proteksi awal /dashboard/*
    ├── app/
    │   ├── page.tsx              # Landing Page
    │   ├── login/page.tsx        # Login + akun demo cepat
    │   ├── verifikasi/page.tsx   # Cek keaslian PO
    │   ├── api/
    │   │   ├── katalog/[id]/approve/route.ts   # Uji SEC-01
    │   │   ├── resep/[id]/route.ts             # Uji SEC-02
    │   │   └── po/verify/route.ts              # Uji SEC-03
    │   └── dashboard/
    │       ├── layout.tsx        # Header, info peran, Logout, panel simulator
    │       ├── admin/page.tsx    # Kurasi katalog, kuota, terbitkan PO
    │       ├── supplier/page.tsx # Katalog miliknya, PO masuk
    │       └── umkm/page.tsx     # Kalkulator HPP, Gabung Kuota
    ├── components/
    │   └── security-simulator.tsx
    ├── actions/                  # Pembungkus tipis untuk UI
    │   ├── auth.actions.ts
    │   ├── katalog.actions.ts
    │   ├── resep.actions.ts
    │   └── pooling.actions.ts
    └── lib/                      # Khusus server, kecuali hpp.ts
        ├── services/
        │   ├── katalog.service.ts
        │   ├── resep.service.ts
        │   └── pooling.service.ts
        ├── auth/session.ts       # Tanda tangan & verifikasi cookie, requireRole
        ├── store/mock-db.ts      # In-memory store + seed
        ├── crypto/po-signature.ts
        ├── security/log.ts       # Log percobaan pelanggaran
        └── hpp.ts                # Fungsi hitung murni
```

Modul rahasia (`auth`, `store`, `crypto`, `services`, `security`) diawali `import "server-only"`.

## 4. Model Data (Fase 1)

| Entitas | Field utama |
| :--- | :--- |
| `User` | `id`, `nama`, `role`, `whatsapp` (opsional, khusus supplier) |
| `Katalog` | `id`, `supplierId`, `namaBahan`, `hargaPasarPerKg`, `hargaGrosirPerKg`, `minKuotaKg`, `status` |
| `Resep` | `id`, `umkmId`, `namaProduk`, `jumlahUnit`, `hargaJualPerUnit`, `bahan[]` |
| `Bahan` (isi resep) | `nama`, `takaranGram`, `hargaEceranPerKg`, `katalogId` (opsional) |
| `PoolingOrder` | `id`, `katalogId`, `status`, `kontribusi[]` (`umkmId`, `kg`), `po` (opsional) |
| `PurchaseOrder` | `idPo`, `supplierId`, `namaBahan`, `totalKg`, `hargaGrosirPerKg`, `timestamp`, `signature` |
| `SecurityLog` | `waktu`, `userId`, `role`, `aksi`, `alasan` |

Harga disimpan sebagai bilangan bulat rupiah.

## 5. Pemisahan Tanggung Jawab

* **Landing Page:** publik, statis atau SSR, tanpa data internal pengguna.
* **Actions dan Route Handlers:** menerima request, memanggil service, membentuk respons.
* **Services:** menghitung ulang agregasi kuota, menyaring data peserta, memeriksa hak akses, dan memicu pembuatan tanda tangan PO.
* **Store:** hanya baca dan tulis data.

## 6. Migrasi Fase 2

`mock-db.ts` dibuat dengan kontrak fungsi `async` yang tidak bergantung pada UI. Targetnya, migrasi ke Supabase cukup mengubah lapisan penyimpanan. Autentikasi (Supabase Auth), kebijakan RLS, dan penanganan transaksi kuota tetap memerlukan pekerjaan tambahan.

# LokalHPP

Kalkulator HPP privat untuk UMKM Ekraf dan agregasi belanja grosir supplier lokal dengan kontrol otorisasi server-side dan Purchase Order bertanda tangan HMAC-SHA256.

## Cara Menjalankan (Lokal)

1. Salin `.env.example` menjadi `.env.local` dan isi `SESSION_SECRET_KEY` serta `PO_SECRET_KEY` dengan kunci acak minimal 32 byte:
   ```bash
   node -e "console.log('SESSION_SECRET_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('PO_SECRET_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Pasang dependensi dan jalankan server pengembangan:
   ```bash
   npm install
   npm run dev
   ```
3. Jalankan unit test, typecheck, dan build:
   ```bash
   npm test
   npm run lint
   npm run build
   ```

## Akun Demo (Fase 1 Prototipe)

| ID | Nama | Peran | Catatan |
| :--- | :--- | :--- | :--- |
| `umkm-1` | Kedai Kopi Senja | `umkm` | Akun demo utama, memiliki `resep-1` |
| `umkm-2` | Roastery & Bakehouse Pagi | `umkm` | Pemilik `resep-2` (target uji IDOR SEC-02) |
| `umkm-3` | Dapur Kue Lapis Sejahtera | `umkm` | UMKM peserta patungan |
| `sup-1` | Koperasi Kopi Nusantara | `supplier` | Pemilik katalog `Biji Kopi Lokal` |
| `sup-2` | Sentra Gula Aren & Susu Lokal | `supplier` | Memiliki 1 katalog `pending` (`kat-3`) |
| `admin-1` | Budi Santoso | `admin` | Kurasi katalog & penerbitan PO |

## Langkah Demo Utama

1. Buka `/` lalu klik **Masuk / Mulai Demo** menuju `/login`.
2. Masuk sebagai `umkm-1`, lihat Kalkulator HPP Privat (saat ini berlabel estimasi) dan gabung **10 kg** ke katalog **Biji Kopi Lokal** (`40/50 kg` berubah menjadi `50/50 kg` berstatus `KUOTA PENUH`, dan HPP langsung menjadi `HPP BERLAKU`).
3. Buka panel **Uji Keamanan** di dasbor untuk menjalankan simulasi `SEC-01`, `SEC-02`, dan `SEC-03` langsung ke server.
4. Keluar dan masuk sebagai `admin-1` untuk menyetujui katalog `pending`, mencentang **Transfer sudah diverifikasi**, dan menekan **Terbitkan PO**.
5. Masuk sebagai `sup-1` untuk melihat PO terbit lengkap dengan signature HMAC-SHA256, lalu uji di `/verifikasi`.

## Batasan Fase 1

Data disimpan pada *in-memory store* server (`globalThis`). Data akan kembali ke kondisi seed awal apabila server di-restart. Fitur akun demo cepat tanpa kata sandi hanya ditujukan untuk evaluasi prototipe.

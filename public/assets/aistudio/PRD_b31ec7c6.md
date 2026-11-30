# PRD: LokalHPP

**Kalkulator HPP & Agregasi Belanja Supplier Lokal (Prototipe UI & Keamanan)**

Dokumen terkait: [ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md) · [USER-STORIES.md](USER-STORIES.md)

## 1. Tujuan

Aplikasi web ringan, terdiri dari **Landing Page** dan **dasbor multi-peran**, yang membantu UMKM Ekraf:

1. Menghitung Harga Pokok Produksi (HPP) secara akurat.
2. Menekan biaya bahan baku lewat patungan kuota grosir ke supplier lokal terkurasi, tanpa membocorkan resep.

## 2. Pengguna

| Pengguna | Kode peran | Kebutuhan |
| :--- | :--- | :--- |
| Pengunjung Publik | tanpa sesi | Memahami manfaat, alur 3 peran, dan keamanan data sebelum masuk |
| UMKM / Owner | `umkm` | Mencatat resep, membandingkan HPP eceran vs grosir, patungan kuota secara anonim |
| Supplier Lokal | `supplier` | Mengelola katalog miliknya dan memantau PO gabungan |
| Admin Platform | `admin` | Memverifikasi supplier, menyetujui katalog, memantau kuota, menerbitkan PO lewat web |

Di Fase 1, verifikasi kredibilitas supplier dilakukan di luar aplikasi. Persetujuan katalog oleh Admin menjadi tanda lolos verifikasi.

## 3. Lingkup

### 3.1 Wajib (MVP, Fase 1: tanpa database eksternal)

| Fitur | Story |
| :--- | :--- |
| Landing Page (`/`): Hero, perbandingan penghematan HPP, alur 3 peran, kartu keamanan | US-00 |
| Login berbasis peran (`/login`) dengan akun demo cepat | US-01 |
| Katalog grosir: input Supplier dan persetujuan Admin | US-02 |
| Kalkulator HPP privat dan simulasi penghematan | US-03 |
| Patungan kuota anonim dengan progress bar | US-04 |
| PO gabungan bertanda tangan HMAC-SHA256, terbit di web, verifikasi PO, dan kirim via WhatsApp (opsional) | US-05 |
| Otorisasi ketat dan simulator uji keamanan | US-06 |

### 3.2 Bonus / Fase 2

| Fitur | Story |
| :--- | :--- |
| Migrasi ke Supabase PostgreSQL & Auth | US-07 |
| Pembaruan HPP aktual dan saran harga jual saat PO `selesai` | US-08 |
| Filter kategori dan pencarian supplier terdekat | US-09 |
| Rekomendasi efisiensi margin berbasis AI | US-10 |

### 3.3 Di Luar Lingkup

* Payment gateway. Admin memverifikasi transfer secara manual di luar aplikasi sebelum menerbitkan PO.
* Manajemen logistik dan kurir pihak ketiga.

## 4. Alur Utama

1. **Eksplorasi:** Pengunjung membuka `/` lalu menekan **"Masuk / Mulai Demo"**.
2. **Kurasi katalog:** Supplier menginput harga pasar, harga grosir, dan minimal kuota. Admin menyetujui katalog agar tampil ke UMKM.
3. **Hitung HPP:** UMKM memasukkan resep dan harga jual, lalu membandingkan HPP eceran dengan estimasi HPP grosir.
4. **Patungan:** UMKM menekan **"Gabung Kuota"** sesuai kebutuhan. Server menjumlahkan kuota tanpa membuka identitas atau resep antar-UMKM.
5. **Rilis PO:** Setelah kuota penuh, Admin menekan **"Terbitkan PO"** di dasbor web. PO bertanda tangan langsung tampil di dasbor Supplier. Jika perlu, Admin dapat menekan **"Kirim via WhatsApp"** (opsional).

## 5. Aturan Bisnis

### 5.1 Status

| Objek | Alur status |
| :--- | :--- |
| Katalog | `pending` → `approved` |
| Pooling order | `terbuka` → `penuh` → `po_terbit` → `selesai` (Fase 2) |

### 5.2 Perhitungan HPP

* `biaya bahan = takaran dalam kg × harga per kg`
* `HPP per unit = total biaya bahan ÷ jumlah unit yang dihasilkan`
* `penghematan (Rp) = HPP eceran − HPP grosir`
* `margin (%) = (harga jual − HPP) ÷ harga jual × 100`
* `kenaikan margin = margin grosir − margin eceran` (satuan: poin persentase)
* Bahan tanpa katalog `approved` tetap memakai harga eceran di kedua sisi.
* Fase 1 hanya menghitung biaya bahan baku (tanpa tenaga kerja dan overhead).

### 5.3 Kuota

* Hanya katalog `approved` yang dapat diikuti.
* Jumlah harus berupa bilangan bulat kg, minimal 1.
* Jumlah tidak boleh melebihi sisa kuota. Permintaan berlebih ditolak.
* Sebelum kuota penuh, harga grosir berlabel **estimasi**.
* Setelah penuh, bagi UMKM peserta, harga grosir bahan tersebut menjadi **HPP berlaku**.
* Harga aktual setelah PO `selesai` dan saran harga jual masuk US-08.

## 6. Teknis, Data, dan Penyimpanan

* **Stack:** Next.js 16 (App Router), Tailwind CSS 4, Lucide React, Vercel (paket gratis).
* **Fase 1:** server-side in-memory store dengan seed data, diakses lewat Server Actions dan Route Handlers.
* **Batasan Fase 1:** data in-memory hilang saat server restart. Di Vercel, data juga dapat berbeda antar-instance. Untuk demo yang konsisten, jalankan secara lokal.
* **Sesi:** cookie HTTP-Only yang ditandatangani server, bukan `localStorage`.
* **Rahasia:** `PO_SECRET_KEY` dan `SESSION_SECRET_KEY` hanya ada di server (`.env.local` saat lokal, Environment Variables saat di Vercel).
* **Fase 2:** Supabase (PostgreSQL + Row Level Security) dengan tabel `profiles`, `katalog_supplier`, `resep_umkm`, `pooling_order`. Tabel peserta patungan dan log keamanan perlu dirancang saat migrasi.

## 7. Aturan Keamanan

* Seluruh baca dan tulis data melalui server. Server memeriksa sesi, peran, dan kepemilikan data sebelum mengeksekusi.
* Resep hanya dapat dibaca UMKM pemiliknya.
* UMKM hanya melihat total kg patungan dan kontribusinya sendiri.
* PO hanya sah jika tanda tangan HMAC-SHA256 lolos verifikasi di server.

Detail kontrol ada di [SECURITY.md](SECURITY.md).

## 8. Kriteria Penerimaan

### 8.1 Skenario Berhasil

* **Kondisi awal:** Katalog "Biji Kopi Lokal" (minimal 50 kg) berstatus `approved` dengan 40 kg terkumpul dari UMKM lain. Pengguna masuk dari Landing Page sebagai `umkm`.
* **Tindakan:** Membuka kalkulator HPP, lalu menekan **"Gabung Kuota"** sebanyak 10 kg.
* **Hasil:**
  * Pesanan 10 kg tersimpan.
  * Total menjadi 50/50 kg dengan label `KUOTA PENUH` dan status `penuh`.
  * HPP berlaku turun sesuai harga grosir.
  * Tombol **"Terbitkan PO"** aktif di dasbor Admin (setelah diterbitkan, PO tampil di dasbor Supplier pemilik katalog).

### 8.2 Skenario Ditolak

* **Kondisi awal:** Pengguna masuk sebagai `supplier` atau `umkm`.
* **Tindakan:** Memaksa aksi approve katalog lewat bypass UI, atau meminta resep milik UMKM lain.
* **Hasil:** Server menolak dengan `403 Forbidden`, mencatat log pelanggaran, dan tidak mengubah data.

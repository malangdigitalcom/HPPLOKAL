# Standar Keamanan: LokalHPP

Dokumen terkait: [PRD.md](PRD.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [USER-STORIES.md](USER-STORIES.md)

Kontrol *Security by Design* untuk prototipe, diselaraskan dengan pilar Peris.ai. Dokumen ini adalah target yang harus dibuktikan lewat pengujian, bukan sertifikasi.

## 1. Pilar 1: Autentikasi (Siapa penggunanya?)

* Tiga peran: `admin`, `supplier`, `umkm`.
* Cookie sesi berisi `userId`, `role`, dan waktu kedaluwarsa, ditandatangani HMAC-SHA256 dengan `SESSION_SECRET_KEY`.
* Atribut cookie: `HttpOnly`, `SameSite=Strict`, `Secure` (di produksi), `Path=/`, dan masa berlaku terbatas.
* `HttpOnly` mencegah JavaScript membaca cookie, tetapi tidak mencegah XSS. Tanda tangan sesi membuat perubahan isi cookie terdeteksi.
* `src/proxy.ts` mengarahkan pengunjung `/dashboard/*` tanpa sesi sah ke `/login`.
* **Khusus prototipe:** akun demo cepat membuat siapa pun bisa masuk sebagai peran apa pun, termasuk `admin`. Jangan isi data asli, dan hapus fitur ini sebelum produksi.

## 2. Pilar 2: Otorisasi Server-Side (Apa yang boleh dilakukan?)

* **Zero-Trust Frontend:** menyembunyikan tombol bukan kontrol keamanan.
* Setiap halaman, Server Action, dan Route Handler memeriksa sesi. Service memeriksa peran dan kepemilikan.
* `userId` dan `role` selalu diambil dari sesi, tidak pernah dari input klien.
* Semua input divalidasi di server (tipe, rentang, status objek).

### Matriks Akses

| Aksi | `admin` | `supplier` | `umkm` |
| :--- | :---: | :---: | :---: |
| Tambah katalog | ✗ | ✓ (miliknya) | ✗ |
| Approve katalog | ✓ | ✗ | ✗ |
| Lihat katalog | semua | miliknya | hanya `approved` |
| Baca/tulis resep | ✗ | ✗ | ✓ (miliknya) |
| Gabung kuota | ✗ | ✗ | ✓ |
| Lihat progres kuota | total | total bahan miliknya | total + kontribusinya |
| Terbitkan PO | ✓ | ✗ | ✗ |
| Lihat PO | semua | miliknya | ✗ |

Cek keaslian PO (`/verifikasi`) bersifat publik dan hanya menjawab sah atau tidak sah.

### Privasi

* Resep hanya dikembalikan jika `session.userId === resep.umkmId`. Tidak ada jalur baca resep untuk `admin` atau `supplier`.
* Respons progres kuota tidak memuat nama atau ID peserta lain. Penyaringan dilakukan di server.
* **Keterbatasan:** jika hanya ada satu peserta lain, jumlah pesanannya dapat disimpulkan dari total, walau identitasnya tetap tersembunyi.

## 3. Pilar 3: Perlindungan Secret Key (Di mana rahasia disimpan?)

* `PO_SECRET_KEY` dan `SESSION_SECRET_KEY` berbeda, acak, minimal 32 byte.
* Tanpa awalan `NEXT_PUBLIC_`; hanya dibaca modul `server-only`.
* `.env.local` masuk `.gitignore`. Hanya `.env.example` tanpa nilai yang di-commit.
* Jika variabel kosong, aplikasi gagal dengan pesan jelas. Tidak ada nilai cadangan di kode.
* Rahasia tidak ditulis ke log.

### Tanda Tangan PO

* Algoritma: HMAC-SHA256 dengan `PO_SECRET_KEY`.
* Payload: `idPo`, `supplierId`, `namaBahan`, `totalKg`, `hargaGrosirPerKg`, `timestamp`.
* Payload diserialisasi sebagai JSON array dengan urutan tetap, agar batas antar-field tidak ambigu.
* Verifikasi dilakukan di server dengan `crypto.timingSafeEqual` (panjang diperiksa lebih dulu).
* Jalur utama PO adalah dasbor web: Supplier hanya dapat melihat PO miliknya.
* Salinan di luar aplikasi, termasuk pesan WhatsApp opsional, memuat seluruh field payload dan signature.
* Tanda tangan membuktikan isi PO berasal dari server dan tidak berubah. Ia tidak mencegah PO asli dikirim ulang, sehingga penerima perlu mencocokkan `idPo`.

## 4. Pencatatan Pelanggaran

Setiap penolakan `403` dicatat (waktu, `userId`, peran, aksi, alasan) ke log server dan in-memory store. Log in-memory hilang saat restart.

## 5. Matriks Uji Ketahanan (Red Teaming Demo)

| Kode | Serangan | Langkah uji | Respons yang diharapkan |
| :--- | :--- | :--- | :--- |
| **SEC-01** | Privilege Escalation | Login `umkm`, paksa approve katalog lewat simulator | HTTP `403`, "Hanya Admin yang berhak menyetujui katalog"; status katalog tetap |
| **SEC-02** | IDOR / Data Leakage | Login `supplier`, `admin`, atau UMKM lain, minta resep milik UMKM | HTTP `403` tanpa data resep |
| **SEC-03** | PO Forgery | Ubah satu field PO atau pakai signature acak, lalu verifikasi | `INVALID_SIGNATURE` |
| **SEC-04** | Client Secret Exposure | Periksa Sources, Network, dan hasil build klien | Nilai rahasia tidak ditemukan |
| **SEC-05** | Session Tampering | Ubah isi cookie sesi lewat DevTools | Sesi ditolak: halaman redirect ke `/login`, API mengembalikan `401` |

Tanpa sesi sah, API mengembalikan `401`. Sesi sah tetapi tidak berhak mendapat `403`.

Untuk SEC-04, cari **nilai** rahasianya, bukan hanya nama variabelnya.

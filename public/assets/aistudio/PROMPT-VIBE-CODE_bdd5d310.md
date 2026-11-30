# Prompt Vibe Code: LokalHPP

## Cara Pakai

1. Taruh `PRD.md`, `ARCHITECTURE.md`, `SECURITY.md`, dan `USER-STORIES.md` di folder `doc/`.
2. Kirim **Prompt 0**, lalu Prompt 1 sampai 6 **satu per satu**.
3. Lanjut ke tahap berikutnya hanya jika "Cek" tahap itu lolos. Lalu commit.
4. Jika ada error, pakai **Prompt Perbaikan**.

---

## Prompt 0: Konteks & Aturan Main

```text
Kamu adalah senior full-stack engineer. Kita membangun LokalHPP: landing page,
kalkulator HPP privat untuk UMKM, dan patungan kuota grosir ke supplier lokal.

Baca dulu doc/PRD.md, doc/ARCHITECTURE.md, doc/SECURITY.md, doc/USER-STORIES.md.
Keempatnya adalah sumber kebenaran. Periksa juga kode yang sudah ada.
Jangan menimpa pekerjaan yang ada tanpa memberi tahu saya.

Stack: Next.js 16 App Router, TypeScript strict, Tailwind CSS 4, Lucide React.
Tanpa database eksternal di Fase 1.

Aturan wajib:
1. Pakai src/proxy.ts dengan fungsi `proxy`, bukan middleware.ts.
2. proxy.ts bukan satu-satunya pengaman. Setiap page, Server Action, dan
   Route Handler memeriksa sesi; service memeriksa peran dan kepemilikan.
3. userId dan role hanya diambil dari sesi, tidak dari input klien.
4. Modul rahasia memakai `import "server-only"`. Jangan gunakan NEXT_PUBLIC_
   untuk rahasia dan jangan tulis nilai cadangan rahasia di kode.
5. Jangan kirim data ke client lalu menyaringnya di sana. Saring di server.
6. Jangan pakai forbidden() / authInterrupts.
7. Teks UI dalam Bahasa Indonesia, format Rupiah id-ID, tampilan mobile-first.
8. Kerjakan hanya tahap yang saya minta. Jangan kerjakan fitur Fase 2.
9. Di akhir tiap tahap: jalankan lint dan build, perbaiki error, lalu laporkan
   file yang diubah, cara mengetes, dan hal yang belum selesai. Jangan klaim
   sesuatu sudah diuji jika belum kamu jalankan.
10. Jika dokumen ambigu atau bertentangan, tanyakan sebelum mengubah perilaku.
11. Cek dokumentasi sesuai versi Next.js yang terpasang sebelum memakai API-nya.

Sekarang jangan menulis kode. Ringkas pemahamanmu, buat rencana singkat,
dan sebutkan hal yang masih ambigu.
```

---

## Prompt 1: Fondasi & Landing Page (US-00)

```text
Kerjakan Tahap 1.
- Siapkan proyek (jika belum ada) dan struktur folder sesuai ARCHITECTURE.md.
- Buat .env.example berisi PO_SECRET_KEY= dan SESSION_SECRET_KEY=.
  Pastikan .env.local masuk .gitignore. Beri saya perintah untuk membuat
  nilai acak 32 byte.
- Buat landing page di "/": hero, CTA "Masuk / Mulai Demo" ke /login,
  contoh perbandingan HPP berlabel ilustrasi, alur 3 peran, dan 3 kartu
  keamanan (Isolasi Resep, Otorisasi RBAC, Tanda Tangan PO).
- Desain: hangat, bersih, dan tepercaya untuk pelaku UMKM. Hindari tampilan
  template generik. Jangan buat testimoni, angka pengguna, atau klaim
  sertifikasi palsu.
```

**Cek:** halaman rapi di lebar 375px dan desktop; CTA menuju `/login`.

---

## Prompt 2: Data, Sesi & Login (US-01)

```text
Kerjakan Tahap 2.
- Buat tipe data sesuai ARCHITECTURE.md bagian 4.
- Buat mock-db.ts dengan fungsi async. Simpan state di globalThis agar tidak
  ter-reset oleh hot reload.
- Seed: 1 admin, 2 supplier, 3 UMKM; katalog "Biji Kopi Lokal" approved
  dengan minimal 50 kg dan 40 kg terkumpul dari UMKM selain akun demo utama;
  1 katalog pending; resep contoh untuk 2 UMKM. Nomor WhatsApp berupa
  placeholder yang bisa saya ganti.
- Buat session.ts: cookie bertanda tangan HMAC sesuai SECURITY.md pilar 1,
  serta helper requireSession dan requireRole.
- Buat /login dengan tombol akun demo. Server hanya menerima ID akun demo
  yang terdaftar.
- Buat proxy.ts, layout dasbor, logout, dan 3 halaman dasbor kosong yang
  masing-masing memeriksa peran di server.
- Buat security/log.ts.
```

**Cek:** tiap akun masuk ke dasbornya; URL dasbor peran lain ditolak; cookie yang diubah membuat sesi tidak berlaku.

---

## Prompt 3: Katalog & Kurasi (US-02)

```text
Kerjakan Tahap 3.
- katalog.service.ts: tambah, daftar sesuai peran, dan approve, dengan
  validasi input dan matriks akses di SECURITY.md.
- Dasbor supplier: form tambah katalog dan daftar miliknya beserta status.
- Dasbor admin: daftar pending dan tombol "Approve Katalog".
- Server Action tipis yang memanggil service. Untuk penolakan, kembalikan
  { ok: false, status: 403, message } dan catat ke security log.
```

**Cek:** produk baru berstatus `pending`; setelah di-approve, statusnya `approved`; supplier tidak melihat katalog supplier lain.

---

## Prompt 4: Kalkulator HPP & Patungan (US-03, US-04)

```text
Kerjakan Tahap 4.
- hpp.ts: fungsi murni sesuai rumus PRD 5.2. Tangani jumlah unit 0 dan harga
  jual 0 tanpa menghasilkan NaN atau Infinity. Buat unit test kecil dengan
  test runner yang tersedia.
- resep.service.ts: baca dan simpan hanya untuk UMKM pemilik.
- pooling.service.ts: gabung kuota sesuai PRD 5.3. Pemeriksaan sisa kuota dan
  penambahan harus terjadi tanpa `await` di antaranya, agar request bersamaan
  tidak melewati batas.
- Respons untuk UMKM hanya berisi totalKg, minKuotaKg, kontribusiSaya, status.
- Dasbor UMKM: kalkulator dengan hasil instan, daftar katalog approved,
  progress bar, dan tombol "Gabung Kuota". Beri label "estimasi" sebelum
  kuota penuh.
```

**Cek:** gabung 10 kg mengubah 40/50 menjadi 50/50 dan HPP berlaku turun; tambahan berikutnya ditolak; respons di tab Network tidak memuat identitas UMKM lain.

---

## Prompt 5: PO Bertanda Tangan lewat Web (US-05)

```text
Kerjakan Tahap 5.
- po-signature.ts: sign dan verify sesuai SECURITY.md "Tanda Tangan PO".
- Admin: pantau total kuota. Tombol "Terbitkan PO" aktif hanya saat
  status penuh dan setelah checkbox "Transfer sudah diverifikasi" dicentang.
  Server memeriksa keduanya dan menolak PO ganda.
- Setelah terbit, PO langsung tersedia di dasbor web. Admin melihat semua PO.
  Supplier hanya melihat PO miliknya: rincian, status, dan signature.
  Data cukup diperbarui saat halaman dimuat ulang.
- Opsional: tombol "Kirim via WhatsApp" dengan tautan
  https://wa.me/{nomor}?text={pesan} memakai encodeURIComponent. Sembunyikan
  tombol jika supplier tidak punya nomor. Status PO tidak berubah karenanya.
- PO dan pesan WhatsApp tidak boleh memuat identitas UMKM.
- Buat /verifikasi dan POST /api/po/verify. Hasilnya hanya SAH atau
  INVALID_SIGNATURE.
- Tambahkan unit test: PO asli lolos; perubahan tiap field gagal; signature
  dengan panjang salah gagal tanpa crash.
```

**Cek:** PO yang diterbitkan Admin muncul di dasbor supplier pemiliknya (tidak di supplier lain) tanpa membuka WhatsApp; PO asli lolos verifikasi; ubah total kg lalu hasilnya `INVALID_SIGNATURE`.

---

## Prompt 6: Simulator Keamanan & Audit Akhir (US-06)

```text
Kerjakan Tahap 6.
- Buat Route Handler uji sesuai ARCHITECTURE.md. Semuanya memanggil service
  yang sama dengan Server Action. Tanpa sesi = 401; tidak berhak = 403.
- Karena cookie dipakai untuk mengubah data, periksa header Origin pada
  Route Handler yang melakukan mutasi.
- Buat panel simulator di dasbor untuk SEC-01 sampai SEC-03. Gunakan fetch
  nyata dan tampilkan status serta respons asli, bukan hasil tiruan.
  Simulator tidak boleh punya jalur khusus yang melewati pemeriksaan.
- Audit seluruh page, Server Action, dan Route Handler terhadap matriks akses.
- Jalankan SEC-01 sampai SEC-05. Untuk SEC-04, cari nilai kedua secret di
  hasil build klien (.next/static) tanpa mencetak nilainya.
- Jalankan skenario berhasil dan ditolak di PRD bagian 8.
- Buat README singkat: cara menjalankan, akun demo, langkah demo, dan batasan
  in-memory store.
- Laporkan tabel: kode uji, cara uji, hasil (LOLOS/GAGAL/BELUM DIUJI).
```

**Cek:** ulangi sendiri SEC-01 sampai SEC-05 di browser. Jangan hanya mengandalkan laporan AI.

---

## Prompt Perbaikan

```text
Ada masalah di Tahap [nomor].
Langkah: [apa yang saya lakukan]
Harapan: [seharusnya]
Kenyataan: [yang terjadi]
Error: [tempel pesan error, tanpa secret]

Cari akar masalahnya dulu dan jelaskan singkat. Perbaiki dengan perubahan
sekecil mungkin. Jangan melonggarkan aturan keamanan atau menghapus test agar
error hilang. Setelah itu jalankan ulang lint, build, dan test terkait.
```

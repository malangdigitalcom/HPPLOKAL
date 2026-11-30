# User Stories & Kriteria Penerimaan: LokalHPP

Dokumen terkait: [PRD.md](PRD.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md)

## A. Lingkup Wajib (MVP)

### US-00: Landing Page & Edukasi Keamanan

**Sebagai** Pengunjung Publik, **saya ingin** melihat manfaat, alur kerja, dan standar keamanan, **sehingga** saya paham sebelum masuk.

- [ ] Hero Section dengan CTA **"Masuk / Mulai Demo"** menuju `/login`.
- [ ] Contoh perbandingan penghematan HPP, diberi label ilustrasi.
- [ ] Ringkasan alur 3 peran: Supplier, Admin, UMKM.
- [ ] Kartu keamanan: Isolasi Resep, Otorisasi RBAC, Tanda Tangan PO.

### US-01: Login Multi-Peran

**Sebagai** pengguna terdaftar, **saya ingin** masuk lewat `/login` atau akun demo cepat, **sehingga** saya diarahkan ke dasbor sesuai peran.

- [ ] Sesi disimpan di cookie HTTP-Only bertanda tangan.
- [ ] Diarahkan ke `/dashboard/admin`, `/dashboard/supplier`, atau `/dashboard/umkm`.
- [ ] Membuka dasbor peran lain ditolak.
- [ ] Logout menghapus sesi dan kembali ke `/`.

### US-02: Katalog Grosir & Kurasi

**Sebagai** Supplier Lokal, **saya ingin** menginput bahan, harga pasar, harga grosir, dan minimal kuota, **sehingga** produk saya bisa dikurasi dan ditawarkan ke UMKM.

- [ ] Produk baru berstatus `pending`.
- [ ] Angka harus positif; harga grosir lebih rendah dari harga pasar.
- [ ] Admin melihat daftar `pending` dan menekan **"Approve Katalog"**.
- [ ] Hanya katalog `approved` yang tampil ke UMKM.

### US-03: Kalkulator HPP Privat

**Sebagai** UMKM, **saya ingin** memasukkan resep dan membandingkan HPP eceran vs grosir, **sehingga** saya tahu penghematan per unit.

- [ ] Input: nama produk, jumlah unit, harga jual, dan daftar bahan (takaran, harga eceran, katalog terkait).
- [ ] Menampilkan HPP eceran, HPP grosir, selisih Rp, dan kenaikan margin (poin persentase) secara instan.
- [ ] Harga grosir berlabel estimasi sampai kuota penuh.
- [ ] Resep tidak dapat diakses peran atau UMKM lain.

### US-04: Patungan Kuota Anonim

**Sebagai** UMKM, **saya ingin** menggabungkan kebutuhan bahan ke kuota grosir `approved`, **sehingga** saya mendapat harga grosir walau kebutuhan saya di bawah minimal order.

- [ ] Progress bar bertambah sesuai kg yang diinput.
- [ ] Input di bawah 1 kg, bukan bilangan bulat, atau melebihi sisa kuota ditolak.
- [ ] Identitas peserta lain tidak dikirim server.
- [ ] Saat penuh: label `KUOTA PENUH`, status `penuh`, HPP berlaku peserta diperbarui.

### US-05: Penerbitan PO Gabungan lewat Web

**Sebagai** Admin, **saya ingin** menerbitkan PO saat kuota 100%, **sehingga** Supplier menerima pesanan yang dapat diverifikasi.

- [ ] Tombol **"Terbitkan PO"** di dasbor Admin hanya aktif saat status `penuh`.
- [ ] Admin mencentang konfirmasi bahwa transfer sudah diverifikasi.
- [ ] Server membuat signature HMAC-SHA256 dan mengubah status ke `po_terbit`.
- [ ] Satu pooling order hanya menghasilkan satu PO.
- [ ] Setelah terbit, PO tampil di dasbor Supplier pemilik katalog (rincian dan signature) tanpa perlu WhatsApp.
- [ ] Opsional: tombol **"Kirim via WhatsApp"** membuka tautan `https://wa.me/...` berisi pesan PO terstruktur. Status PO tidak bergantung pada tombol ini.
- [ ] Halaman `/verifikasi` menyatakan PO sah atau `INVALID_SIGNATURE`.
- [ ] Supplier hanya melihat PO miliknya, tanpa identitas UMKM.

### US-06: Otorisasi & Simulator Uji Keamanan

**Sebagai** Auditor / Juri, **saya ingin** mencoba bypass hak akses dari browser, **sehingga** terbukti server menolaknya.

- [ ] Panel simulator di dasbor mengirim request nyata ke server (SEC-01 sampai SEC-03).
- [ ] Panel menampilkan status HTTP dan pesan dari server.
- [ ] Akses ilegal menghasilkan `403`, tercatat di log, dan data tidak berubah.
- [ ] SEC-04 dan SEC-05 dapat diuji manual lewat DevTools.

## B. Lingkup Bonus (Fase 2)

| Kode | Story |
| :--- | :--- |
| US-07 | Migrasi ke Supabase PostgreSQL, Supabase Auth, dan RLS |
| US-08 | Setelah PO `selesai`, perbarui HPP aktual dan saran harga jual UMKM |
| US-09 | Filter kategori bahan dan jarak supplier per kecamatan/kota |
| US-10 | Asisten AI untuk rekomendasi kombinasi bahan paling efisien |

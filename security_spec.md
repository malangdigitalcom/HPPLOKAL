# Security Specification: LokalHPP Firestore Rules

## 1. Data Invariants
1. Pengguna tidak dapat menetapkan peran `admin` sendiri saat membuat profil `/users/{uid}`.
2. Resep (`/resep/{resepId}`) hanya dapat dibaca, dibuat, diubah, atau dihapus oleh UMKM pemiliknya (`umkmId == request.auth.uid`). Tidak ada jalur baca untuk Admin maupun Supplier.
3. Katalog baru (`/katalog/{katalogId}`) wajib berstatus `pending`, memiliki `hargaGrosirPerKg < hargaPasarPerKg`, dan `supplierId == request.auth.uid`.
4. Hanya Admin yang dapat menyetujui katalog (`pending -> approved`) dan menerbitkan Purchase Order (`/purchase_orders/{idPo}`).
5. Penggabungan kuota di `/pooling/{katalogId}` hanya boleh menambah `totalKg` secara positif tanpa melebihi `minKuotaKg`, dengan `status` otomatis menjadi `penuh` saat `totalKg == minKuotaKg`, dan tidak pernah menyimpan identitas peserta lain di dokumen agregasi publik.
6. Kontribusi UMKM di `/pooling/{katalogId}/kontribusi/{umkmUid}` hanya dapat dibaca dan ditulis oleh `umkmUid == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (Wajib Ditolak `PERMISSION_DENIED`)
1. **Self-Assigned Admin Role**: User biasa membuat `/users/{uid}` dengan `{ role: "admin" }`.
2. **Ghost Field Injection on User**: User membuat `/users/{uid}` dengan field tambahan `{ isVerified: true }`.
3. **IDOR Read Resep**: UMKM A atau Supplier atau Admin membaca `/resep/{resepMilikUmkmB}`.
4. **Resep Ownership Spoof**: UMKM A membuat `/resep/{id}` dengan `umkmId: "umkmB"`.
5. **Privilege Escalation Approve Katalog**: UMKM meng-update `/katalog/{id}` mengubah `status: "approved"`.
6. **Supplier Forgery Create Katalog**: Supplier A membuat `/katalog/{id}` dengan `supplierId: "supplierB"`.
7. **Invalid Pricing Katalog**: Supplier membuat `/katalog/{id}` dengan `hargaGrosirPerKg >= hargaPasarPerKg`.
8. **Quota Overfill**: UMKM meng-update `/pooling/{katalogId}` dengan `totalKg > minKuotaKg`.
9. **Quota Status Bypass**: UMKM meng-update `/pooling/{katalogId}` mengubah `status: "po_terbit"`.
10. **IDOR Read Kontribusi**: UMKM A membaca `/pooling/{katalogId}/kontribusi/{umkmB}`.
11. **Fake PO Creation**: Supplier atau UMKM membuat `/purchase_orders/{idPo}`.
12. **Client Timestamp Tampering**: Klien mengirim `createdAt` atau `updatedAt` berbeda dari `request.time`.

import assert from 'node:assert/strict';
import { calculateHpp } from '../shared/hpp';
import { signPurchaseOrder, verifyPurchaseOrder } from '../server/crypto/po-signature';
import { approveKatalog } from '../server/services/katalog.service';
import { issuePurchaseOrder, joinQuota, listPoolingForUmkm } from '../server/services/pooling.service';
import { getResepByIdForUser } from '../server/services/resep.service';
import { findUserById, resetDbForTesting } from '../server/store/mock-db';
import type { Katalog, PurchaseOrderPayload } from '../shared/types';

async function runTests() {
  console.log('Menjalankan unit test LokalHPP...');

  // 1. HPP Pure Calculation Tests
  const sampleKatalog: Katalog[] = [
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
      id: 'kat-pending',
      supplierId: 'sup-1',
      namaBahan: 'Susu Bubuk',
      hargaPasarPerKg: 90000,
      hargaGrosirPerKg: 70000,
      minKuotaKg: 30,
      status: 'pending',
    },
  ];

  const hppNormal = calculateHpp(
    [
      {
        id: 'b1',
        nama: 'Biji Kopi Lokal',
        takaranGram: 1000,
        hargaEceranPerKg: 120000,
        katalogId: 'kat-1',
      },
      {
        id: 'b2',
        nama: 'Susu Bubuk (Belum Approved)',
        takaranGram: 1000,
        hargaEceranPerKg: 90000,
        katalogId: 'kat-pending',
      },
    ],
    100,
    5000,
    sampleKatalog
  );

  assert.equal(hppNormal.totalBiayaEceran, 210000);
  assert.equal(hppNormal.totalBiayaGrosir, 178000); // Only kat-1 uses grosir
  assert.equal(hppNormal.hppEceran, 2100);
  assert.equal(hppNormal.hppGrosir, 1780);
  assert.equal(hppNormal.penghematanPerUnit, 320);
  assert.ok(hppNormal.kenaikanMarginPoin > 0);
  assert.equal(hppNormal.statusKeseluruhan, 'estimasi');

  // Zero unit & zero selling price safety (must not produce NaN or Infinity)
  const hppZero = calculateHpp(
    [{ id: 'b1', nama: 'Kopi', takaranGram: 500, hargaEceranPerKg: 100000 }],
    0,
    0,
    sampleKatalog
  );
  assert.equal(Number.isFinite(hppZero.hppEceran), true);
  assert.equal(Number.isFinite(hppZero.hppGrosir), true);
  assert.equal(Number.isFinite(hppZero.marginEceranPersen), true);
  assert.equal(Number.isFinite(hppZero.kenaikanMarginPoin), true);
  assert.equal(hppZero.hppEceran, 0);
  assert.equal(hppZero.marginGrosirPersen, 0);

  console.log('✓ Unit test kalkulasi HPP (termasuk edge case 0 unit & 0 harga jual) lolos.');

  // 2. PO Signature Tests
  const poPayload: PurchaseOrderPayload = {
    idPo: 'PO-2026-TEST01',
    supplierId: 'sup-1',
    namaBahan: 'Biji Kopi Lokal',
    totalKg: 50,
    hargaGrosirPerKg: 88000,
    timestamp: '2026-11-29T12:00:00.000Z',
  };

  const validSig = signPurchaseOrder(poPayload);
  assert.equal(verifyPurchaseOrder(poPayload, validSig), true, 'PO asli harus lolos verifikasi');

  // Tamper every individual field
  assert.equal(verifyPurchaseOrder({ ...poPayload, idPo: 'PO-2026-FAKE' }, validSig), false);
  assert.equal(verifyPurchaseOrder({ ...poPayload, supplierId: 'sup-2' }, validSig), false);
  assert.equal(verifyPurchaseOrder({ ...poPayload, namaBahan: 'Biji Kopi Palsu' }, validSig), false);
  assert.equal(verifyPurchaseOrder({ ...poPayload, totalKg: 51 }, validSig), false);
  assert.equal(verifyPurchaseOrder({ ...poPayload, hargaGrosirPerKg: 80000 }, validSig), false);
  assert.equal(
    verifyPurchaseOrder({ ...poPayload, timestamp: '2026-11-29T12:00:01.000Z' }, validSig),
    false
  );

  // Wrong-length or non-hex signatures must fail cleanly without throwing
  assert.equal(verifyPurchaseOrder(poPayload, ''), false);
  assert.equal(verifyPurchaseOrder(poPayload, 'abc123'), false);
  assert.equal(verifyPurchaseOrder(poPayload, 'z'.repeat(64)), false);
  assert.equal(verifyPurchaseOrder(poPayload, `${validSig}00`), false);

  console.log('✓ Unit test tanda tangan PO HMAC-SHA256 lolos.');

  // 3. Business Logic, RBAC, IDOR & Acceptance Scenario Tests
  await resetDbForTesting();
  const admin = (await findUserById('admin-1'))!;
  const umkm1 = (await findUserById('umkm-1'))!;
  const umkm2 = (await findUserById('umkm-2'))!;
  const sup1 = (await findUserById('sup-1'))!;

  // SEC-01: UMKM tries to approve katalog
  const sec01 = await approveKatalog(umkm1, 'kat-3');
  assert.equal(sec01.ok, false);
  assert.equal(sec01.status, 403);
  assert.equal(sec01.message, 'Hanya Admin yang berhak menyetujui katalog');

  // SEC-02: Supplier and UMKM-1 try to read UMKM-2's recipe
  const sec02Sup = await getResepByIdForUser(sup1, 'resep-2');
  assert.equal(sec02Sup.status, 403);
  const sec02Umkm = await getResepByIdForUser(umkm1, 'resep-2');
  assert.equal(sec02Umkm.status, 403);
  const ownResep = await getResepByIdForUser(umkm2, 'resep-2');
  assert.equal(ownResep.status, 200);

  // PRD 8.1 Acceptance Scenario: umkm-1 joins 10 kg on kat-1 (40/50 -> 50/50)
  const joinRes = await joinQuota(umkm1, 'kat-1', 10);
  assert.equal(joinRes.ok, true);
  assert.equal(joinRes.data?.totalKg, 50);
  assert.equal(joinRes.data?.status, 'penuh');

  // Excess join rejected
  const excessRes = await joinQuota(umkm1, 'kat-1', 1);
  assert.equal(excessRes.ok, false);
  assert.equal(excessRes.status, 400);

  // Privacy: umkm-1 view has no other UMKM IDs
  const umkmPool = await listPoolingForUmkm(umkm1);
  const kat1Pool = umkmPool.find((p) => p.katalogId === 'kat-1')!;
  assert.equal(kat1Pool.kontribusiSaya, 10);
  assert.equal('kontribusi' in kat1Pool, false);

  // Admin issues PO (requires transferVerified = true)
  const poNoVerify = await issuePurchaseOrder(admin, 'kat-1', false);
  assert.equal(poNoVerify.ok, false);
  const poIssued = await issuePurchaseOrder(admin, 'kat-1', true);
  assert.equal(poIssued.ok, true);
  assert.ok(poIssued.data?.signature);

  // Duplicate PO rejected
  const poDup = await issuePurchaseOrder(admin, 'kat-1', true);
  assert.equal(poDup.ok, false);
  assert.equal(poDup.status, 409);

  console.log('✓ Unit test RBAC, isolasi IDOR, patungan kuota, dan penerbitan PO lolos.');
}

runTests().catch((err) => {
  console.error('Unit test gagal:', err);
  process.exit(1);
});

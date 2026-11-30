import assert from 'node:assert/strict';
import http from 'node:http';
import { calculateHpp } from '../shared/hpp';
import { createApiApp } from '../server/app';
import { signPurchaseOrder, verifyPurchaseOrder } from '../server/crypto/po-signature';
import { approveKatalog } from '../server/services/katalog.service';
import { issuePurchaseOrder, joinQuota, listPoolingForUmkm } from '../server/services/pooling.service';
import { getResepByIdForUser, listResepByOwner } from '../server/services/resep.service';
import { findUserById, listUsersPublic, resetDbForTesting } from '../server/store/mock-db';
import type { Katalog, PurchaseOrderPayload } from '../shared/types';

async function runTests() {
  console.log('Menjalankan unit test & security suite LokalHPP...');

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

  // 3. Dummy Data Completeness & Business Logic, RBAC, IDOR & Acceptance Tests
  await resetDbForTesting();
  const demoUsers = await listUsersPublic();
  assert.equal(demoUsers.length, 7, 'Semua 7 akun demo (2 admin, 2 supplier, 3 UMKM) harus tersedia');

  const admin = (await findUserById('admin-1'))!;
  const umkm1 = (await findUserById('umkm-1'))!;
  const umkm2 = (await findUserById('umkm-2'))!;
  const umkm3 = (await findUserById('umkm-3'))!;
  const sup1 = (await findUserById('sup-1'))!;

  assert.equal((await listResepByOwner(umkm1)).data?.length, 2);
  assert.equal((await listResepByOwner(umkm2)).data?.length, 1);
  assert.equal((await listResepByOwner(umkm3)).data?.length, 1);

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

  console.log('✓ Unit test data dummy tiap peran, RBAC, isolasi IDOR, patungan kuota, dan PO lolos.');

  // 4. HTTP Security Integration Tests (Headers, NoSQL/Proto Guard, CSRF, Cookie Tamper, Rate Limit)
  await resetDbForTesting();
  const app = createApiApp({ authRateLimitMax: 4, mutationRateLimitMax: 50, verifyRateLimitMax: 10 });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // Login as umkm-1
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LokalHPP',
      },
      body: JSON.stringify({ demoUserId: 'umkm-1' }),
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(loginRes.headers.get('x-powered-by'), null);
    assert.equal(loginRes.headers.get('x-frame-options'), null);
    assert.equal(loginRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate, private');
    assert.equal(loginRes.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(loginRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

    const rawSetCookie = loginRes.headers.get('set-cookie') ?? '';
    const umkmCookie = rawSetCookie.split(';')[0];
    assert.ok(umkmCookie.startsWith('lokalhpp_session='));

    // Tampered cookie rejected with 401
    const tamperRes = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Cookie: `${umkmCookie}deadbeef` },
    });
    assert.equal(tamperRes.status, 401);

    // Non-admin blocked from /api/security/logs (403)
    const secLogsUmkm = await fetch(`${baseUrl}/api/security/logs`, {
      headers: { Cookie: umkmCookie },
    });
    assert.equal(secLogsUmkm.status, 403);

    // Prototype pollution / NoSQL $ operator payload blocked (400)
    const nosqlRes = await fetch(`${baseUrl}/api/resep`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LokalHPP',
        Cookie: umkmCookie,
      },
      body: JSON.stringify({ namaProduk: { $gt: '' }, jumlahUnit: 10, hargaJualPerUnit: 1000, bahan: [] }),
    });
    assert.equal(nosqlRes.status, 400);

    const protoRes = await fetch(`${baseUrl}/api/resep`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LokalHPP',
        Cookie: umkmCookie,
      },
      body: '{"namaProduk":"Test","__proto__":{"admin":true}}',
    });
    assert.equal(protoRes.status, 400);

    // Invalid ID parameter blocked (400)
    const badIdRes = await fetch(`${baseUrl}/api/resep/bad$id`, {
      headers: { Cookie: umkmCookie },
    });
    assert.equal(badIdRes.status, 400);

    // Cross-origin CSRF mutation rejected (403)
    const csrfRes = await fetch(`${baseUrl}/api/pooling/kat-1/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
        Cookie: umkmCookie,
      },
      body: JSON.stringify({ kg: 1 }),
    });
    assert.equal(csrfRes.status, 403);

    // Login as admin-1 and verify admin-only security logs + seeded PO verification
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LokalHPP',
      },
      body: JSON.stringify({ demoUserId: 'admin-1' }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookie = (adminLoginRes.headers.get('set-cookie') ?? '').split(';')[0];

    const secLogsAdmin = await fetch(`${baseUrl}/api/security/logs`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(secLogsAdmin.status, 200);
    const secLogsJson = (await secLogsAdmin.json()) as { ok: boolean; data: unknown[] };
    assert.ok(secLogsJson.data.length >= 4, 'Log pelanggaran keamanan harus tercatat untuk Admin');

    // Verify seeded PO via /api/po and /api/po/verify
    const poListRes = await fetch(`${baseUrl}/api/po`, {
      headers: { Cookie: adminCookie },
    });
    const poListJson = (await poListRes.json()) as { data: Array<PurchaseOrderPayload & { signature: string }> };
    assert.ok(poListJson.data.length >= 1, 'Admin harus memiliki minimal 1 PO dummy terbit');
    const demoPo = poListJson.data[0];

    const verifyValidRes = await fetch(`${baseUrl}/api/po/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify(demoPo),
    });
    assert.equal(verifyValidRes.status, 200);

    const verifyTamperedRes = await fetch(`${baseUrl}/api/po/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({ ...demoPo, totalKg: demoPo.totalKg + 1 }),
    });
    assert.equal(verifyTamperedRes.status, 400);

    // Rate limiting triggers 429 on auth endpoint after exceeding max=4
    for (let i = 0; i < 2; i++) {
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
        body: JSON.stringify({ demoUserId: 'umkm-1' }),
      });
    }
    const rateLimitedRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({ demoUserId: 'umkm-1' }),
    });
    assert.equal(rateLimitedRes.status, 429);

    console.log('✓ Unit test fitur keamanan HTTP lengkap (headers, NoSQL/proto guard, CSRF, RBAC logs, rate-limit, PO verify) lolos.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 5. Real Email & Password Sign Up / Login Tests
  await resetDbForTesting();
  const authApp = createApiApp({ authRateLimitMax: 20 });
  const authServer = http.createServer(authApp);
  await new Promise<void>((resolve) => authServer.listen(0, '127.0.0.1', resolve));
  const authAddress = authServer.address();
  assert.ok(authAddress && typeof authAddress === 'object');
  const authBaseUrl = `http://127.0.0.1:${authAddress.port}`;

  try {
    // Public signup cannot register admin role
    const adminSignupRes = await fetch(`${authBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Fake Admin',
        email: 'fakeadmin@example.com',
        password: 'PasswordKuat123',
        role: 'admin',
        kota: 'Jakarta',
      }),
    });
    assert.equal(adminSignupRes.status, 400);

    // Valid UMKM signup succeeds and issues session cookie
    const signupRes = await fetch(`${authBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Kopi Sinar Baru',
        email: 'pemilik@kopisinar.id',
        password: 'PasswordKuat123',
        role: 'umkm',
        kota: 'Bandung',
      }),
    });
    assert.equal(signupRes.status, 201);

    // Duplicate email rejected (409)
    const dupSignupRes = await fetch(`${authBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Kopi Sinar Duplikat',
        email: 'pemilik@kopisinar.id',
        password: 'PasswordKuat123',
        role: 'umkm',
        kota: 'Bandung',
      }),
    });
    assert.equal(dupSignupRes.status, 409);

    // Wrong password rejected (401)
    const badPwRes = await fetch(`${authBaseUrl}/api/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        email: 'pemilik@kopisinar.id',
        password: 'SalahPassword999',
      }),
    });
    assert.equal(badPwRes.status, 401);

    // Correct email & password succeeds (200) and authenticates /api/auth/session
    const goodPwRes = await fetch(`${authBaseUrl}/api/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        email: 'pemilik@kopisinar.id',
        password: 'PasswordKuat123',
      }),
    });
    assert.equal(goodPwRes.status, 200);
    const cookie = (goodPwRes.headers.get('set-cookie') ?? '').split(';')[0];
    const sessionRes = await fetch(`${authBaseUrl}/api/auth/session`, {
      headers: { Cookie: cookie },
    });
    assert.equal(sessionRes.status, 200);

    console.log('✓ Unit test Sign Up & Login email/kata sandi (scrypt + anti-admin-signup) lolos.');

    // 6. Admin First-Run Claim, Lock (409), Login & ADMIN_PASSCODE Override Tests
    const statusInitialRes = await fetch(`${authBaseUrl}/api/auth/admin-status`);
    assert.equal(statusInitialRes.status, 200);
    const statusInitialJson = (await statusInitialRes.json()) as {
      data: { envConfigured: boolean; claimed: boolean };
    };
    assert.equal(statusInitialJson.data.envConfigured, false);
    assert.equal(statusInitialJson.data.claimed, false);

    // First-run claim succeeds (201) and assigns admin role
    const claimRes = await fetch(`${authBaseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Admin Utama LokalHPP',
        email: 'admin.utama@lokalhpp.id',
        password: 'AdminPasswordKuat99',
      }),
    });
    assert.equal(claimRes.status, 201);
    const claimJson = (await claimRes.json()) as { user: { role: string } };
    assert.equal(claimJson.user.role, 'admin');

    // Second claim must be rejected (409)
    const repeatClaimRes = await fetch(`${authBaseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Attacker Admin',
        email: 'attacker@example.com',
        password: 'AttackerPassword99',
      }),
    });
    assert.equal(repeatClaimRes.status, 409);

    // Wrong admin password rejected (401)
    const badAdminLoginRes = await fetch(`${authBaseUrl}/api/auth/admin-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        email: 'admin.utama@lokalhpp.id',
        password: 'WrongAdminPassword',
      }),
    });
    assert.equal(badAdminLoginRes.status, 401);

    // Valid claimed admin login succeeds (200)
    const goodAdminLoginRes = await fetch(`${authBaseUrl}/api/auth/admin-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        email: 'admin.utama@lokalhpp.id',
        password: 'AdminPasswordKuat99',
      }),
    });
    assert.equal(goodAdminLoginRes.status, 200);
    const adminLoginCookie = (goodAdminLoginRes.headers.get('set-cookie') ?? '').split(';')[0];
    const adminSessionRes = await fetch(`${authBaseUrl}/api/auth/session`, {
      headers: { Cookie: adminLoginCookie },
    });
    assert.equal(adminSessionRes.status, 200);
    const adminSessionJson = (await adminSessionRes.json()) as { user: { role: string } };
    assert.equal(adminSessionJson.user.role, 'admin');

    // ADMIN_PASSCODE env override takes precedence and blocks claimed fallback
    const prevPasscode = process.env.ADMIN_PASSCODE;
    process.env.ADMIN_PASSCODE = 'PasscodeSuperRahasia2026';
    try {
      const envStatusRes = await fetch(`${authBaseUrl}/api/auth/admin-status`);
      const envStatusJson = (await envStatusRes.json()) as {
        data: { envConfigured: boolean; claimed: boolean };
      };
      assert.equal(envStatusJson.data.envConfigured, true);

      const oldFallbackRes = await fetch(`${authBaseUrl}/api/auth/admin-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
        body: JSON.stringify({ password: 'AdminPasswordKuat99' }),
      });
      assert.equal(oldFallbackRes.status, 401);

      const envPassRes = await fetch(`${authBaseUrl}/api/auth/admin-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
        body: JSON.stringify({ password: 'PasscodeSuperRahasia2026' }),
      });
      assert.equal(envPassRes.status, 200);
    } finally {
      if (prevPasscode === undefined) {
        delete process.env.ADMIN_PASSCODE;
      } else {
        process.env.ADMIN_PASSCODE = prevPasscode;
      }
    }

    console.log('✓ Unit test aktivasi & login Admin (first-run claim lock + ADMIN_PASSCODE override) lolos.');

    // 7. Maximum Request Security & Session Revocation Tests
    // 7a. Logout must revoke session token jti immediately (replayed cookie -> 401)
    const logoutRes = await fetch(`${authBaseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'LokalHPP', Cookie: adminLoginCookie },
    });
    assert.equal(logoutRes.status, 200);
    const replayAfterLogout = await fetch(`${authBaseUrl}/api/auth/session`, {
      headers: { Cookie: adminLoginCookie },
    });
    assert.equal(replayAfterLogout.status, 401, 'Cookie lama harus ditolak setelah logout');

    // 7b. Non-JSON Content-Type mutation rejected with 415
    const badContentTypeRes = await fetch(`${authBaseUrl}/api/auth/password-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'LokalHPP',
      },
      body: 'email=test@example.com&password=Password123',
    });
    assert.equal(badContentTypeRes.status, 415);

    // 7c. Sec-Fetch-Site: cross-site mutation rejected with 403
    const crossSiteRes = await fetch(`${authBaseUrl}/api/auth/password-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
        'X-Requested-With': 'LokalHPP',
      },
      body: JSON.stringify({ email: 'test@example.com', password: 'Password123' }),
    });
    assert.equal(crossSiteRes.status, 403);

    // 7d. Deeply nested JSON (> 8 levels) rejected with 400
    let deepObj: Record<string, unknown> = { leaf: 'x' };
    for (let i = 0; i < 11; i++) {
      deepObj = { nested: deepObj };
    }
    const deepRes = await fetch(`${authBaseUrl}/api/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify(deepObj),
    });
    assert.equal(deepRes.status, 400);

    // 7e. HTTP Parameter Pollution (duplicate query key) rejected with 400
    const hppRes = await fetch(`${authBaseUrl}/api/auth/admin-status?role=umkm&role=admin`);
    assert.equal(hppRes.status, 400);

    // 7f. Malformed JSON rejected cleanly with 400 (no stack trace)
    const malformedRes = await fetch(`${authBaseUrl}/api/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: '{"email": "broken',
    });
    assert.equal(malformedRes.status, 400);

    // 7g. Weak password without digits rejected (400)
    const weakPwRes = await fetch(`${authBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Usaha Baru',
        email: 'weakpw@example.com',
        password: 'PasswordTanpaAngka',
        role: 'umkm',
        kota: 'Bandung',
      }),
    });
    assert.equal(weakPwRes.status, 400);

    // 7h. custom-login strictly blocks role='admin' (400)
    const customAdminRes = await fetch(`${authBaseUrl}/api/auth/custom-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({
        nama: 'Fake Sim Admin',
        role: 'admin',
        kota: 'Jakarta',
      }),
    });
    assert.equal(customAdminRes.status, 400);

    // 7i. Passwordless /api/auth/login into admin-1 is blocked (403) once Admin is claimed
    const adminDemoBypassRes = await fetch(`${authBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LokalHPP' },
      body: JSON.stringify({ demoUserId: 'admin-1' }),
    });
    assert.equal(adminDemoBypassRes.status, 403);

    console.log('✓ Unit test keamanan request maksimal (token revocation, Content-Type, Fetch Metadata, deep JSON, HPP, anti-bypass Admin) lolos.');
  } finally {
    await new Promise<void>((resolve) => authServer.close(() => resolve()));
  }
}

runTests().catch((err) => {
  console.error('Unit test gagal:', err);
  process.exit(1);
});

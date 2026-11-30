import express, { type NextFunction, type Request, type Response } from 'express';
import {
  clearSessionCookie,
  createSessionToken,
  getSessionFromRequest,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from './auth/session';
import { verifyPurchaseOrder } from './crypto/po-signature';
import { listSecurityLogs, recordSecurityViolation } from './security/log';
import {
  approveKatalog,
  createKatalog,
  listKatalogByRole,
} from './services/katalog.service';
import {
  issuePurchaseOrder,
  joinQuota,
  listPoolingForAdmin,
  listPoolingForSupplier,
  listPoolingForUmkm,
  listPurchaseOrdersByRole,
} from './services/pooling.service';
import {
  getResepByIdForUser,
  listResepByOwner,
  saveResepForUser,
} from './services/resep.service';
import { findOrCreateCustomUser, findUserById, listUsersPublic } from './store/mock-db';
import type { PurchaseOrderPayload, User } from '../shared/types';

declare global {
  namespace Express {
    interface Request {
      authUser?: User;
    }
  }
}

function getExpectedHosts(req: Request): string[] {
  const hosts = new Set<string>();
  const xForwardedHost = req.headers['x-forwarded-host'];
  if (typeof xForwardedHost === 'string') {
    for (const h of xForwardedHost.split(',')) {
      const trimmed = h.trim().toLowerCase();
      if (trimmed) hosts.add(trimmed);
    }
  }
  const host = req.headers.host;
  if (typeof host === 'string' && host.trim()) {
    hosts.add(host.trim().toLowerCase());
  }
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      hosts.add(new URL(appUrl).host.toLowerCase());
    } catch {
      // Ignore malformed env placeholder
    }
  }
  return [...hosts];
}

function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const expectedHosts = getExpectedHosts(req);
  const originHeader = req.headers.origin;

  if (typeof originHeader === 'string' && originHeader.trim()) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (!expectedHosts.includes(originHost)) {
        res.status(403).json({
          ok: false,
          status: 403,
          message: 'Origin permintaan tidak diizinkan.',
        });
        return;
      }
      next();
      return;
    } catch {
      res.status(403).json({
        ok: false,
        status: 403,
        message: 'Header Origin tidak valid.',
      });
      return;
    }
  }

  const refererHeader = req.headers.referer;
  if (typeof refererHeader === 'string' && refererHeader.trim()) {
    try {
      const refererHost = new URL(refererHeader).host.toLowerCase();
      if (expectedHosts.includes(refererHost)) {
        next();
        return;
      }
    } catch {
      // Fall through to custom header check
    }
  }

  if (req.headers['x-requested-with'] === 'LokalHPP') {
    next();
    return;
  }

  // Allow public unauthenticated PO verify endpoint or login without Origin only if no cookie session is used;
  // for cookie-authenticated mutations without Origin/Referer/custom header, reject CSRF.
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    res.status(403).json({
      ok: false,
      status: 403,
      message: 'Permintaan mutasi wajib berasal dari origin aplikasi yang sah.',
    });
    return;
  }

  next();
}

async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const hasRawCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
  const user = await getSessionFromRequest(req);

  if (!user) {
    if (hasRawCookie) {
      clearSessionCookie(req, res);
      recordSecurityViolation({
        userId: 'tampered-cookie',
        role: 'anonim',
        aksi: `${req.method} ${req.originalUrl}`,
        alasan: 'Cookie sesi tidak valid atau signature telah dimodifikasi',
        httpStatus: 401,
      });
    }
    res.status(401).json({
      ok: false,
      status: 401,
      message: hasRawCookie
        ? 'Sesi tidak sah atau cookie telah diubah. Silakan masuk kembali.'
        : 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
    });
    return;
  }

  req.authUser = user;
  next();
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', verifySameOrigin);

  // Public: list available demo accounts (no sensitive data)
  app.get('/api/auth/demo-users', async (_req, res) => {
    const users = await listUsersPublic();
    res.json({ ok: true, users });
  });

  // Public: login with registered demo account ID
  app.post('/api/auth/login', async (req, res) => {
    const demoUserId = typeof req.body?.demoUserId === 'string' ? req.body.demoUserId.trim() : '';
    const user = await findUserById(demoUserId);

    if (!user) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Akun demo tidak ditemukan di sistem.',
      });
      return;
    }

    const token = createSessionToken(user);
    setSessionCookie(req, res, token);

    res.json({
      ok: true,
      status: 200,
      user,
    });
  });

  // Public: login or register with user's own account details
  app.post('/api/auth/custom-login', async (req, res) => {
    const nama = typeof req.body?.nama === 'string' ? req.body.nama.trim() : '';
    const role = req.body?.role;
    const kota = typeof req.body?.kota === 'string' ? req.body.kota.trim() : '';
    const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';

    if (!nama || nama.length < 2 || nama.length > 60) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Nama usaha atau nama pengguna wajib diisi (2–60 karakter).',
      });
      return;
    }

    if (role !== 'umkm' && role !== 'supplier' && role !== 'admin') {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Peran harus dipilih antara UMKM, Supplier, atau Admin.',
      });
      return;
    }

    const user = await findOrCreateCustomUser({
      nama,
      role,
      kota: kota || 'Indonesia',
      whatsapp: role === 'supplier' ? whatsapp : undefined,
    });

    const token = createSessionToken(user);
    setSessionCookie(req, res, token);

    res.json({
      ok: true,
      status: 200,
      user,
    });
  });

  // Logout clears signed HTTP-Only cookie
  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true, status: 200, message: 'Berhasil keluar dari sesi.' });
  });

  // Session inspection (401 when unauthenticated or tampered)
  app.get('/api/auth/session', requireAuth, (req, res) => {
    res.json({
      ok: true,
      status: 200,
      user: req.authUser,
    });
  });

  // Katalog endpoints
  app.get('/api/katalog', requireAuth, async (req, res) => {
    const items = await listKatalogByRole(req.authUser!);
    res.json({ ok: true, status: 200, data: items });
  });

  app.post('/api/katalog', requireAuth, async (req, res) => {
    const result = await createKatalog(req.authUser!, req.body ?? {});
    res.status(result.status).json(result);
  });

  // SEC-01 test endpoint & Admin approval
  app.post('/api/katalog/:id/approve', requireAuth, async (req, res) => {
    const result = await approveKatalog(req.authUser!, String(req.params.id));
    res.status(result.status).json(result);
  });

  // Resep endpoints (strictly private to owner UMKM)
  app.get('/api/resep', requireAuth, async (req, res) => {
    const result = await listResepByOwner(req.authUser!);
    res.status(result.status).json(result);
  });

  app.post('/api/resep', requireAuth, async (req, res) => {
    const result = await saveResepForUser(req.authUser!, req.body ?? {});
    res.status(result.status).json(result);
  });

  app.put('/api/resep/:id', requireAuth, async (req, res) => {
    const result = await saveResepForUser(req.authUser!, {
      ...(req.body ?? {}),
      id: String(req.params.id),
    });
    res.status(result.status).json(result);
  });

  // SEC-02 IDOR test endpoint
  app.get('/api/resep/:id', requireAuth, async (req, res) => {
    const result = await getResepByIdForUser(req.authUser!, String(req.params.id));
    res.status(result.status).json(result);
  });

  // Pooling endpoints (privacy-filtered by server)
  app.get('/api/pooling', requireAuth, async (req, res) => {
    const user = req.authUser!;
    if (user.role === 'umkm') {
      const data = await listPoolingForUmkm(user);
      res.json({ ok: true, status: 200, data });
      return;
    }
    if (user.role === 'supplier') {
      const data = await listPoolingForSupplier(user);
      res.json({ ok: true, status: 200, data });
      return;
    }
    const data = await listPoolingForAdmin();
    res.json({ ok: true, status: 200, data });
  });

  app.post('/api/pooling/:katalogId/join', requireAuth, async (req, res) => {
    const result = await joinQuota(
      req.authUser!,
      String(req.params.katalogId),
      req.body?.kg
    );
    res.status(result.status).json(result);
  });

  app.post('/api/pooling/:katalogId/issue-po', requireAuth, async (req, res) => {
    const result = await issuePurchaseOrder(
      req.authUser!,
      String(req.params.katalogId),
      req.body?.transferVerified
    );
    res.status(result.status).json(result);
  });

  // Purchase Order registry (Admin sees all, Supplier sees own, UMKM gets 403)
  app.get('/api/po', requireAuth, async (req, res) => {
    const result = await listPurchaseOrdersByRole(req.authUser!);
    res.status(result.status).json(result);
  });

  // SEC-03 Public PO verification endpoint
  app.post('/api/po/verify', (req, res) => {
    const body = req.body ?? {};
    const payload: PurchaseOrderPayload = {
      idPo: typeof body.idPo === 'string' ? body.idPo.trim() : '',
      supplierId: typeof body.supplierId === 'string' ? body.supplierId.trim() : '',
      namaBahan: typeof body.namaBahan === 'string' ? body.namaBahan.trim() : '',
      totalKg: Number(body.totalKg),
      hargaGrosirPerKg: Number(body.hargaGrosirPerKg),
      timestamp: typeof body.timestamp === 'string' ? body.timestamp.trim() : '',
    };
    const signature = typeof body.signature === 'string' ? body.signature.trim() : '';

    const isValid =
      Boolean(payload.idPo) &&
      Boolean(payload.supplierId) &&
      Boolean(payload.namaBahan) &&
      Number.isFinite(payload.totalKg) &&
      Number.isFinite(payload.hargaGrosirPerKg) &&
      Boolean(payload.timestamp) &&
      verifyPurchaseOrder(payload, signature);

    if (isValid) {
      res.json({
        ok: true,
        valid: true,
        status: 'SAH',
        message: 'Tanda tangan PO valid dan berasal dari server LokalHPP.',
      });
      return;
    }

    res.status(400).json({
      ok: false,
      valid: false,
      status: 'INVALID_SIGNATURE',
      message: 'INVALID_SIGNATURE — Data PO telah diubah atau tanda tangan tidak cocok.',
    });
  });

  // Security logs for audit & simulator panel
  app.get('/api/security/logs', requireAuth, async (req, res) => {
    const user = req.authUser!;
    const allLogs = await listSecurityLogs();
    const visible =
      user.role === 'admin'
        ? allLogs
        : allLogs.filter((entry) => entry.userId === user.id || entry.userId === 'tampered-cookie');
    res.json({ ok: true, status: 200, data: visible });
  });

  return app;
}

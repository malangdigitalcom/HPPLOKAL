import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import {
  clearSessionCookie,
  createSessionToken,
  getSessionFromRequest,
  parseCookieHeader,
  revokeSessionFromRequest,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from './auth/session';
import { verifyPurchaseOrder } from './crypto/po-signature';
import { listSecurityLogs, recordSecurityViolation } from './security/log';
import {
  enforceJsonContentType,
  isValidResourceId,
  rejectDangerousKeys,
} from './security/sanitize';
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
import {
  authenticateAccountWithPassword,
  authenticateAdmin,
  claimFirstRunAdmin,
  findOrCreateCustomUser,
  findUserById,
  getAdminAuthStatus,
  listUsersPublic,
  registerAccountWithPassword,
} from './store/mock-db';
import type { PurchaseOrderPayload, User } from '../shared/types';

declare global {
  namespace Express {
    interface Request {
      authUser?: User;
    }
  }
}

export interface ApiAppOptions {
  authRateLimitMax?: number;
  adminRateLimitMax?: number;
  mutationRateLimitMax?: number;
  verifyRateLimitMax?: number;
  readRateLimitMax?: number;
}

function isStrongPassword(password: string): boolean {
  return (
    typeof password === 'string' &&
    password.length >= 8 &&
    password.length <= 128 &&
    /[a-zA-Z]/.test(password) &&
    /\d/.test(password)
  );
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

  // Block explicit cross-site Fetch Metadata requests immediately
  const secFetchSite = req.headers['sec-fetch-site'];
  if (typeof secFetchSite === 'string' && secFetchSite.toLowerCase() === 'cross-site') {
    recordSecurityViolation({
      userId: 'cross-site-fetch',
      role: 'anonim',
      aksi: `${req.method} ${req.path}`,
      alasan: 'Permintaan cross-site diblokir oleh Fetch Metadata guard',
      httpStatus: 403,
    });
    res.status(403).json({
      ok: false,
      status: 403,
      message: 'Permintaan lintas situs tidak diizinkan.',
    });
    return;
  }

  const expectedHosts = getExpectedHosts(req);
  const originHeader = req.headers.origin;

  if (typeof originHeader === 'string' && originHeader.trim()) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (!expectedHosts.includes(originHost)) {
        recordSecurityViolation({
          userId: 'cross-origin',
          role: 'anonim',
          aksi: `${req.method} ${req.originalUrl}`,
          alasan: `CSRF Origin mismatch (${originHost})`,
          httpStatus: 403,
        });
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

  // For cookie-authenticated mutations without Origin/Referer/custom header, reject CSRF.
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    recordSecurityViolation({
      userId: 'csrf-cookie',
      role: 'anonim',
      aksi: `${req.method} ${req.originalUrl}`,
      alasan: 'Mutasi cookie tanpa header Origin/Referer/X-Requested-With',
      httpStatus: 403,
    });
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
        alasan: 'Cookie sesi tidak valid, telah dicabut, atau signature dimodifikasi',
        httpStatus: 401,
      });
    }
    res.status(401).json({
      ok: false,
      status: 401,
      message: hasRawCookie
        ? 'Sesi tidak sah atau sudah kedaluwarsa. Silakan masuk kembali.'
        : 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
    });
    return;
  }

  req.authUser = user;
  next();
}

function validateIdParam(paramName: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const val = String(req.params[paramName] ?? '');
    if (!isValidResourceId(val)) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Format ID parameter tidak valid.',
      });
      return;
    }
    next();
  };
}

export function createApiApp(options: ApiAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers (iframe-compatible for AI Studio preview: frameguard & CSP disabled for Vite dev)
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
      permittedCrossDomainPolicies: { permittedPolicies: 'none' },
      dnsPrefetchControl: { allow: false },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    );
    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.use('/api', enforceJsonContentType);
  app.use(express.json({ limit: '64kb', strict: true }));

  // Handle malformed JSON / oversized body cleanly without leaking stack traces
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err) {
      const errType = (err as { type?: string }).type;
      if (errType === 'entity.too.large') {
        recordSecurityViolation({
          userId: 'payload-limit',
          role: 'anonim',
          aksi: `${req.method} ${req.path}`,
          alasan: 'Ukuran payload JSON melebihi batas 64KB',
          httpStatus: 413,
        });
        res.status(413).json({
          ok: false,
          status: 413,
          message: 'Ukuran payload permintaan melebihi batas maksimal.',
        });
        return;
      }
      if (errType === 'entity.parse.failed') {
        res.status(400).json({
          ok: false,
          status: 400,
          message: 'Format body JSON tidak valid.',
        });
        return;
      }
    }
    next(err);
  });

  app.use('/api', rejectDangerousKeys);
  app.use('/api', verifySameOrigin);

  const createRateHandler = (label: string) => (req: Request, res: Response) => {
    recordSecurityViolation({
      userId: req.authUser?.id ?? 'rate-limited',
      role: req.authUser?.role ?? 'anonim',
      aksi: `${req.method} ${req.originalUrl}`,
      alasan: `Batas frekuensi ${label} terlampaui`,
      httpStatus: 429,
    });
    res.status(429).json({
      ok: false,
      status: 429,
      message: 'Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu beberapa saat.',
    });
  };

  const apiReadLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: options.readRateLimitMax ?? 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => !['GET', 'HEAD'].includes(req.method.toUpperCase()),
    handler: createRateHandler('pembacaan API'),
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: options.authRateLimitMax ?? 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: createRateHandler('autentikasi'),
  });

  const adminAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: options.adminRateLimitMax ?? 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: createRateHandler('autentikasi Admin'),
  });

  const mutationLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: options.mutationRateLimitMax ?? 150,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase()),
    handler: createRateHandler('mutasi data'),
  });

  const verifyLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: options.verifyRateLimitMax ?? 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: createRateHandler('verifikasi PO'),
  });

  app.use('/api', apiReadLimiter);
  app.use('/api', mutationLimiter);

  const isAdminDemoLocked = () => {
    const status = getAdminAuthStatus();
    return status.envConfigured || status.claimed || process.env.NODE_ENV === 'production';
  };

  // Public: list available demo accounts (omits Admin demo accounts once Admin lock/prod is active)
  app.get('/api/auth/demo-users', async (_req, res) => {
    const users = await listUsersPublic();
    const filtered = isAdminDemoLocked() ? users.filter((u) => u.role !== 'admin') : users;
    res.json({ ok: true, users: filtered });
  });

  // Public: simulation login with registered demo account ID (blocks Admin once locked/prod)
  app.post('/api/auth/login', authLimiter, async (req, res) => {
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

    if (user.role === 'admin' && isAdminDemoLocked()) {
      recordSecurityViolation({
        userId: demoUserId,
        role: 'anonim',
        aksi: 'POST /api/auth/login',
        alasan: 'Percobaan bypass masuk Admin tanpa sandi melalui mode simulasi',
        httpStatus: 403,
      });
      res.status(403).json({
        ok: false,
        status: 403,
        message: 'Akses Admin dilindungi kata sandi. Silakan masuk melalui tab Akses Admin di /login.',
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

  // Public: real Sign Up (email + scrypt-hashed password; role restricted to umkm/supplier)
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const nama = typeof req.body?.nama === 'string' ? req.body.nama.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role;
    const kota = typeof req.body?.kota === 'string' ? req.body.kota.trim() : '';
    const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';

    if (!nama || nama.length < 2 || nama.length > 60) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Nama usaha atau nama lengkap wajib diisi (2–60 karakter).',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Format email tidak valid.',
      });
      return;
    }

    if (!isStrongPassword(password)) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Kata sandi wajib 8–128 karakter dan mengandung kombinasi huruf serta angka.',
      });
      return;
    }

    if (role !== 'umkm' && role !== 'supplier') {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Pendaftaran akun baru hanya tersedia untuk peran UMKM atau Supplier.',
      });
      return;
    }

    const created = await registerAccountWithPassword({
      email,
      password,
      nama,
      role,
      kota: kota.slice(0, 40) || 'Indonesia',
      whatsapp: role === 'supplier' ? whatsapp : undefined,
    });

    if (!created.ok) {
      res.status(created.status).json({
        ok: false,
        status: created.status,
        message: created.message,
      });
      return;
    }

    const token = createSessionToken(created.user);
    setSessionCookie(req, res, token);

    res.status(201).json({
      ok: true,
      status: 201,
      message: 'Pendaftaran akun berhasil.',
      user: created.user,
    });
  });

  // Public: real Login (email + password verified against scrypt hash)
  app.post('/api/auth/password-login', authLimiter, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password || email.length > 160 || password.length > 128) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Email dan kata sandi wajib diisi dengan format valid.',
      });
      return;
    }

    const user = await authenticateAccountWithPassword(email, password);
    if (!user) {
      recordSecurityViolation({
        userId: email.slice(0, 60),
        role: 'anonim',
        aksi: 'POST /api/auth/password-login',
        alasan: 'Email atau kata sandi tidak cocok',
        httpStatus: 401,
      });
      res.status(401).json({
        ok: false,
        status: 401,
        message: 'Email atau kata sandi salah. Silakan periksa kembali.',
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

  // Public: inspect whether server Admin passcode is configured or already claimed
  app.get('/api/auth/admin-status', (_req, res) => {
    res.json({
      ok: true,
      status: 200,
      data: getAdminAuthStatus(),
    });
  });

  // Public (one-time bootstrap): claim first-run Admin password when ADMIN_PASSCODE is unset
  app.post('/api/auth/admin-claim', adminAuthLimiter, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const nama = typeof req.body?.nama === 'string' ? req.body.nama.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Format email Admin tidak valid.',
      });
      return;
    }

    if (!isStrongPassword(password)) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Kata sandi Admin wajib 8–128 karakter dan mengandung kombinasi huruf serta angka.',
      });
      return;
    }

    const claimed = await claimFirstRunAdmin({ email, password, nama });
    if (!claimed.ok) {
      res.status(claimed.status).json({
        ok: false,
        status: claimed.status,
        message: claimed.message,
      });
      return;
    }

    const token = createSessionToken(claimed.user);
    setSessionCookie(req, res, token);

    res.status(201).json({
      ok: true,
      status: 201,
      message: 'Akun Admin berhasil diaktifkan.',
      user: claimed.user,
    });
  });

  // Public: Admin login via ADMIN_PASSCODE env or claimed Admin password
  app.post('/api/auth/admin-login', adminAuthLimiter, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password || password.length > 128) {
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Kata sandi / passcode Admin wajib diisi.',
      });
      return;
    }

    const user = await authenticateAdmin({ email: email || undefined, password });
    if (!user) {
      recordSecurityViolation({
        userId: email ? email.slice(0, 60) : 'admin-login',
        role: 'anonim',
        aksi: 'POST /api/auth/admin-login',
        alasan: 'Percobaan masuk Admin dengan kredensial tidak valid',
        httpStatus: 401,
      });
      res.status(401).json({
        ok: false,
        status: 401,
        message: 'Email atau kata sandi Admin tidak sesuai.',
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

  // Public (simulation only): create temporary UMKM/Supplier profile; Admin strictly forbidden
  app.post('/api/auth/custom-login', authLimiter, async (req, res) => {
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

    if (role !== 'umkm' && role !== 'supplier') {
      if (role === 'admin') {
        recordSecurityViolation({
          userId: nama.slice(0, 40),
          role: 'anonim',
          aksi: 'POST /api/auth/custom-login',
          alasan: 'Percobaan membuat akun Admin melalui mode simulasi tanpa kata sandi',
          httpStatus: 403,
        });
      }
      res.status(400).json({
        ok: false,
        status: 400,
        message: 'Simulasi profil cepat hanya tersedia untuk peran UMKM atau Supplier.',
      });
      return;
    }

    const user = await findOrCreateCustomUser({
      nama,
      role,
      kota: kota.slice(0, 40) || 'Indonesia',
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

  // Logout immediately revokes token jti on server and clears HTTP-Only cookie
  app.post('/api/auth/logout', (req, res) => {
    revokeSessionFromRequest(req);
    clearSessionCookie(req, res);
    res.json({ ok: true, status: 200, message: 'Berhasil keluar dari sesi.' });
  });

  // Session inspection (401 when unauthenticated, revoked, or tampered)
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

  app.post('/api/katalog/:id/approve', requireAuth, validateIdParam('id'), async (req, res) => {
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

  app.put('/api/resep/:id', requireAuth, validateIdParam('id'), async (req, res) => {
    const result = await saveResepForUser(req.authUser!, {
      ...(req.body ?? {}),
      id: String(req.params.id),
    });
    res.status(result.status).json(result);
  });

  app.get('/api/resep/:id', requireAuth, validateIdParam('id'), async (req, res) => {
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

  app.post(
    '/api/pooling/:katalogId/join',
    requireAuth,
    validateIdParam('katalogId'),
    async (req, res) => {
      const result = await joinQuota(
        req.authUser!,
        String(req.params.katalogId),
        req.body?.kg
      );
      res.status(result.status).json(result);
    }
  );

  app.post(
    '/api/pooling/:katalogId/issue-po',
    requireAuth,
    validateIdParam('katalogId'),
    async (req, res) => {
      const result = await issuePurchaseOrder(
        req.authUser!,
        String(req.params.katalogId),
        req.body?.transferVerified
      );
      res.status(result.status).json(result);
    }
  );

  // Purchase Order registry (Admin sees all, Supplier sees own, UMKM gets 403)
  app.get('/api/po', requireAuth, async (req, res) => {
    const result = await listPurchaseOrdersByRole(req.authUser!);
    res.status(result.status).json(result);
  });

  // Public PO verification endpoint
  app.post('/api/po/verify', verifyLimiter, (req, res) => {
    const body = req.body ?? {};
    const payload: PurchaseOrderPayload = {
      idPo: typeof body.idPo === 'string' ? body.idPo.trim().slice(0, 64) : '',
      supplierId: typeof body.supplierId === 'string' ? body.supplierId.trim().slice(0, 64) : '',
      namaBahan: typeof body.namaBahan === 'string' ? body.namaBahan.trim().slice(0, 100) : '',
      totalKg: Number(body.totalKg),
      hargaGrosirPerKg: Number(body.hargaGrosirPerKg),
      timestamp: typeof body.timestamp === 'string' ? body.timestamp.trim().slice(0, 64) : '',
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

  // Security logs restricted strictly to Admin
  app.get('/api/security/logs', requireAuth, async (req, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      recordSecurityViolation({
        userId: user.id,
        role: user.role,
        aksi: 'READ_SECURITY_LOGS',
        alasan: 'Hanya Admin yang berhak mengakses log keamanan',
        httpStatus: 403,
      });
      res.status(403).json({
        ok: false,
        status: 403,
        message: 'Akses ditolak: Log keamanan hanya dapat diakses oleh Admin.',
      });
      return;
    }

    const allLogs = await listSecurityLogs();
    res.json({ ok: true, status: 200, data: allLogs });
  });

  // Fallback generic error handler (no stack trace exposure)
  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (!res.headersSent) {
      res.status(500).json({
        ok: false,
        status: 500,
        message: 'Terjadi kesalahan internal saat memproses permintaan.',
      });
    }
  });

  return app;
}

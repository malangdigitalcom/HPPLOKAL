import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearSessionCookie, getSessionFromRequest, parseCookieHeader, SESSION_COOKIE_NAME } from './server/auth/session';
import { createApiApp } from './server/app';
import { recordSecurityViolation } from './server/security/log';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  // Server-side route guard for /dashboard/* (first line of defense matching proxy.ts concept)
  app.get(['/dashboard', '/dashboard/*'], async (req, res, next) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const hasRawCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
    const user = await getSessionFromRequest(req);

    if (!user) {
      if (hasRawCookie) {
        clearSessionCookie(req, res);
        recordSecurityViolation({
          userId: 'tampered-cookie',
          role: 'anonim',
          aksi: `PAGE_VISIT ${req.originalUrl}`,
          alasan: 'Cookie sesi tidak valid saat mengakses halaman dasbor',
          httpStatus: 401,
        });
      }
      res.redirect(302, '/login');
      return;
    }

    next();
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`LokalHPP server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LokalHPP server:', err);
  process.exit(1);
});

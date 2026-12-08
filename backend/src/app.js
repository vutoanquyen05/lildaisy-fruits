import path from 'node:path';
import express from 'express';
import { PROJECT_ROOT } from './config/env.js';
import { checkDatabaseHealth } from './db/pool.js';
import { attachSessionUser } from './middleware/auth.js';
import { subscribeSse } from './realtime/sseHub.js';
import { adminRouter } from './routes/adminRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { storeRouter } from './routes/storeRoutes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');

  // Cho phép gọi API từ cả cùng cổng (:3000) lẫn Live Server cục bộ (:5500, :4173, ...)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, Accept'
      );
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.use(express.json({ limit: '12mb' }));
  app.use(attachSessionUser);

  app.get('/api/health', async (_req, res) => {
    try {
      const serverTime = await checkDatabaseHealth();
      return res.json({ ok: true, database: 'postgresql', serverTime });
    } catch (error) {
      return res.status(503).json({
        ok: false,
        database: 'postgresql',
        errorMessage: error instanceof Error ? error.message : 'Database unavailable',
      });
    }
  });

  app.get('/api/events', subscribeSse);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', storeRouter);

  // Phục vụ tài nguyên tĩnh cho cả trang khách hàng (/) và trang quản trị (/admin-web)
  app.use('/images', express.static(path.join(PROJECT_ROOT, 'images')));
  app.use('/styles', express.static(path.join(PROJECT_ROOT, 'styles')));
  app.use('/src', express.static(path.join(PROJECT_ROOT, 'src')));
  app.use('/admin-web', express.static(path.join(PROJECT_ROOT, 'admin-web')));

  app.get('/', (_req, res) => {
    res.sendFile(path.join(PROJECT_ROOT, 'index.html'));
  });
  app.get('/index.html', (_req, res) => {
    res.sendFile(path.join(PROJECT_ROOT, 'index.html'));
  });

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, errorMessage: 'API endpoint không tồn tại.' });
  });

  // Centralized Error Handler
  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(500).json({
      ok: false,
      errorMessage: 'Lỗi máy chủ nội bộ. Vui lòng thử lại sau.',
    });
  });

  return app;
}

import crypto from 'node:crypto';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { pool, withTransaction } from '../db/pool.js';
import { requireAdmin } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime/sseHub.js';
import {
  mapCategoryRow,
  mapFeedbackRow,
  mapOrderRow,
  mapProductRow,
} from '../utils/mappers.js';

const VALID_GROUPS = new Set(['baskets', 'boxes', 'fruits']);

function normalizeStoredImage(rawImage) {
  return String(rawImage || '')
    .trim()
    .replace(/^\.\.\/client-web\/images\//, 'images/')
    .replace(/^\.\.\/images\//, 'images/');
}

async function ensureCategoryForGroup(client, label, group) {
  const cleanLabel = String(label || '').trim();
  if (!cleanLabel) return;
  const type = group === 'fruits' ? 'origin' : 'occasion';
  const id = `cat-${crypto.randomUUID().slice(0, 8)}`;
  await client.query(
    `INSERT INTO categories (id, type, label)
     VALUES ($1, $2, $3)
     ON CONFLICT (type, LOWER(label)) DO NOTHING`,
    [id, type, cleanLabel]
  );
}

async function listAllProducts(clientOrPool = pool) {
  const { rows } = await clientOrPool.query('SELECT * FROM products ORDER BY id ASC');
  return rows.map(mapProductRow);
}

async function listAllCategories(clientOrPool = pool) {
  const { rows } = await clientOrPool.query(
    'SELECT * FROM categories ORDER BY created_at ASC, id ASC'
  );
  return rows.map(mapCategoryRow);
}

async function listAllOrders(clientOrPool = pool) {
  const { rows } = await clientOrPool.query('SELECT * FROM orders ORDER BY created_at DESC');
  return rows.map(mapOrderRow);
}

async function listAllFeedbacks(clientOrPool = pool) {
  const { rows } = await clientOrPool.query('SELECT * FROM feedbacks ORDER BY created_at DESC');
  return rows.map(mapFeedbackRow);
}

async function syncFeedbacksFromGoogleSheet() {
  if (!ENV.feedbackSheetUrl) return { synced: false };
  const sep = ENV.feedbackSheetUrl.includes('?') ? '&' : '?';
  const response = await fetch(`${ENV.feedbackSheetUrl}${sep}t=${Date.now()}`, { method: 'GET' });
  if (!response.ok) return { synced: false };
  const data = await response.json();
  if (!data?.ok || !Array.isArray(data.items)) return { synced: false };

  await withTransaction(async client => {
    await client.query(`DELETE FROM feedbacks WHERE id LIKE 'sheet-%'`);
    for (const item of data.items) {
      await client.query(
        `INSERT INTO feedbacks (id, full_name, email, message, status, sheet_row_number, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, to_timestamp($7 / 1000.0))
         ON CONFLICT (id) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           message = EXCLUDED.message,
           status = EXCLUDED.status,
           sheet_row_number = EXCLUDED.sheet_row_number`,
        [
          String(item.id),
          String(item.fullName || 'Khách ghé thăm'),
          String(item.email || ''),
          String(item.message || ''),
          item.status === 'read' ? 'read' : 'unread',
          item.rowNumber ? Number(item.rowNumber) : null,
          Number(item.createdAt) || Date.now(),
        ]
      );
    }
  });
  return { synced: true };
}

export const adminRouter = Router();

adminRouter.use(requireAdmin);

adminRouter.get('/bootstrap', async (_req, res, next) => {
  try {
    const [products, categories, orders, feedbacks] = await Promise.all([
      listAllProducts(),
      listAllCategories(),
      listAllOrders(),
      listAllFeedbacks(),
    ]);
    return res.json({ ok: true, products, categories, orders, feedbacks });
  } catch (error) {
    return next(error);
  }
});

adminRouter.get('/products', async (_req, res, next) => {
  try {
    return res.json({ ok: true, products: await listAllProducts() });
  } catch (error) {
    return next(error);
  }
});

adminRouter.post('/products', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || '').trim();
    const description = String(req.body?.description || '').trim();
    const image = normalizeStoredImage(req.body?.image);
    const price = Number(req.body?.price);
    const group = VALID_GROUPS.has(req.body?.group) ? req.body.group : 'baskets';
    const active = req.body?.active !== false;

    if (!name) {
      return res.status(400).json({ ok: false, errorMessage: 'Vui lòng nhập tên sản phẩm.' });
    }
    if (!category) {
      return res
        .status(400)
        .json({ ok: false, errorMessage: 'Vui lòng nhập dịp tặng hoặc xuất xứ.' });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ ok: false, errorMessage: 'Giá sản phẩm phải lớn hơn 0.' });
    }

    const outcome = await withTransaction(async client => {
      const inserted = await client.query(
        `INSERT INTO products (product_group, name, category, price, description, image, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [group, name, category, Math.round(price), description, image, active]
      );
      await ensureCategoryForGroup(client, category, group);
      const [products, categories] = await Promise.all([
        listAllProducts(client),
        listAllCategories(client),
      ]);
      return { product: mapProductRow(inserted.rows[0]), products, categories };
    });

    broadcastEvent('products:changed', { id: outcome.product.id });
    broadcastEvent('categories:changed');
    return res.status(201).json({ ok: true, ...outcome });
  } catch (error) {
    return next(error);
  }
});

adminRouter.put('/products/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || '').trim();
    const description = String(req.body?.description || '').trim();
    const image = normalizeStoredImage(req.body?.image);
    const price = Number(req.body?.price);
    const group = VALID_GROUPS.has(req.body?.group) ? req.body.group : 'baskets';
    const active = req.body?.active !== false;

    if (!Number.isInteger(productId)) {
      return res.status(400).json({ ok: false, errorMessage: 'Mã sản phẩm không hợp lệ.' });
    }
    if (!name) {
      return res.status(400).json({ ok: false, errorMessage: 'Vui lòng nhập tên sản phẩm.' });
    }
    if (!category) {
      return res
        .status(400)
        .json({ ok: false, errorMessage: 'Vui lòng nhập dịp tặng hoặc xuất xứ.' });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ ok: false, errorMessage: 'Giá sản phẩm phải lớn hơn 0.' });
    }

    const outcome = await withTransaction(async client => {
      const updated = await client.query(
        `UPDATE products
         SET product_group = $1, name = $2, category = $3, price = $4,
             description = $5, image = $6, active = $7, updated_at = NOW()
         WHERE id = $8
         RETURNING *`,
        [group, name, category, Math.round(price), description, image, active, productId]
      );
      if (updated.rowCount === 0) return null;
      await ensureCategoryForGroup(client, category, group);
      const [products, categories] = await Promise.all([
        listAllProducts(client),
        listAllCategories(client),
      ]);
      return { product: mapProductRow(updated.rows[0]), products, categories };
    });

    if (!outcome) {
      return res.status(404).json({ ok: false, errorMessage: 'Không tìm thấy sản phẩm.' });
    }

    broadcastEvent('products:changed', { id: outcome.product.id });
    broadcastEvent('categories:changed');
    return res.json({ ok: true, ...outcome });
  } catch (error) {
    return next(error);
  }
});

adminRouter.delete('/products/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const deleted = await pool.query('DELETE FROM products WHERE id = $1 RETURNING id', [
      productId,
    ]);
    if (deleted.rowCount === 0) {
      return res.status(404).json({ ok: false, errorMessage: 'Không tìm thấy sản phẩm.' });
    }
    const products = await listAllProducts();
    broadcastEvent('products:changed', { id: productId });
    return res.json({ ok: true, products });
  } catch (error) {
    return next(error);
  }
});

adminRouter.get('/categories', async (_req, res, next) => {
  try {
    return res.json({ ok: true, categories: await listAllCategories() });
  } catch (error) {
    return next(error);
  }
});

adminRouter.post('/categories', async (req, res, next) => {
  try {
    const cleanLabel = String(req.body?.label || '').trim();
    const validType = req.body?.type === 'origin' ? 'origin' : 'occasion';

    if (!cleanLabel) {
      return res
        .status(400)
        .json({ ok: false, errorMessage: 'Vui lòng nhập tên dịp tặng hoặc xuất xứ.' });
    }

    const duplicate = await pool.query(
      `SELECT 1 FROM categories WHERE type = $1 AND LOWER(label) = LOWER($2)`,
      [validType, cleanLabel]
    );
    if (duplicate.rowCount > 0) {
      return res
        .status(409)
        .json({ ok: false, errorMessage: `"${cleanLabel}" đã có trong danh sách.` });
    }

    const id = `cat-${crypto.randomUUID().slice(0, 8)}`;
    const inserted = await pool.query(
      `INSERT INTO categories (id, type, label) VALUES ($1, $2, $3) RETURNING *`,
      [id, validType, cleanLabel]
    );
    const categories = await listAllCategories();
    broadcastEvent('categories:changed', { id });
    return res.status(201).json({
      ok: true,
      category: mapCategoryRow(inserted.rows[0]),
      categories,
    });
  } catch (error) {
    return next(error);
  }
});

adminRouter.delete('/categories/:id', async (req, res, next) => {
  try {
    const categoryId = String(req.params.id || '').trim();
    await pool.query('DELETE FROM categories WHERE id = $1', [categoryId]);
    const categories = await listAllCategories();
    broadcastEvent('categories:changed', { id: categoryId });
    return res.json({ ok: true, categories });
  } catch (error) {
    return next(error);
  }
});

adminRouter.get('/orders', async (_req, res, next) => {
  try {
    return res.json({ ok: true, orders: await listAllOrders() });
  } catch (error) {
    return next(error);
  }
});

adminRouter.patch('/orders/:id/confirm', async (req, res, next) => {
  try {
    const orderId = String(req.params.id || '').trim();
    const cleanEstimate = String(req.body?.estimatedDelivery || '').trim();
    const cleanNote = String(req.body?.adminNote || '').trim();

    if (!cleanEstimate) {
      return res
        .status(400)
        .json({ ok: false, errorMessage: 'Vui lòng nhập thời gian giao dự kiến.' });
    }

    const updated = await pool.query(
      `UPDATE orders
       SET status = 'approved', estimated_delivery = $1, admin_note = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [cleanEstimate, cleanNote, orderId]
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({ ok: false, errorMessage: 'Không tìm thấy đơn hàng.' });
    }

    const orders = await listAllOrders();
    broadcastEvent('orders:changed', { orderId, status: 'approved' });
    return res.json({ ok: true, order: mapOrderRow(updated.rows[0]), orders });
  } catch (error) {
    return next(error);
  }
});

adminRouter.patch('/orders/:id/deliver', async (req, res, next) => {
  try {
    const orderId = String(req.params.id || '').trim();
    const existing = await pool.query('SELECT status FROM orders WHERE id = $1', [orderId]);
    if (existing.rowCount === 0) {
      return res.status(404).json({ ok: false, errorMessage: 'Không tìm thấy đơn hàng.' });
    }
    if (existing.rows[0].status !== 'approved') {
      return res
        .status(400)
        .json({ ok: false, errorMessage: 'Chỉ có thể hoàn tất giao cho đơn đã duyệt.' });
    }

    const updated = await pool.query(
      `UPDATE orders SET status = 'delivered', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [orderId]
    );
    const orders = await listAllOrders();
    broadcastEvent('orders:changed', { orderId, status: 'delivered' });
    return res.json({ ok: true, order: mapOrderRow(updated.rows[0]), orders });
  } catch (error) {
    return next(error);
  }
});

adminRouter.post('/revenue/sync-sheet', async (req, res, next) => {
  try {
    if (!ENV.feedbackSheetUrl) {
      return res.status(400).json({ ok: false, errorMessage: 'Chưa cấu hình URL Google Sheets.' });
    }

    const periodLabel = String(req.body?.periodLabel || 'Tất cả thời gian');
    const orders = Array.isArray(req.body?.orders) ? req.body.orders : [];

    const response = await fetch(ENV.feedbackSheetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'syncRevenue', periodLabel, orders }),
    });

    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        errorMessage: `Máy chủ Google Sheets phản hồi lỗi (${response.status}).`,
      });
    }

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return res.status(502).json({
        ok: false,
        errorMessage:
          'Apps Script chưa trả về JSON hợp lệ. Hãy cập nhật mã appscripts/feedback-to-sheets.gs và triển khai phiên bản mới.',
      });
    }

    if (!data?.ok || data.sheet !== 'Doanh thu') {
      return res.status(502).json({
        ok: false,
        errorMessage:
          data?.error ||
          'Apps Script chưa hỗ trợ sheet "Doanh thu". Hãy cập nhật mã appscripts/feedback-to-sheets.gs và triển khai phiên bản mới.',
      });
    }

    return res.json({
      ok: true,
      updatedCount: Number(data.updatedCount ?? orders.length),
      totalRevenue: Number(data.totalRevenue ?? 0),
    });
  } catch (error) {
    return next(error);
  }
});

adminRouter.get('/feedbacks', async (req, res, next) => {
  try {
    if (req.query.syncSheet === '1') {
      try {
        await syncFeedbacksFromGoogleSheet();
      } catch {
        // Vẫn trả dữ liệu từ PostgreSQL ngay cả khi Google Sheets tạm thời ngoại tuyến
      }
    }
    const items = await listAllFeedbacks();
    return res.json({ ok: true, items });
  } catch (error) {
    return next(error);
  }
});

adminRouter.patch('/feedbacks/:id/read', async (req, res, next) => {
  try {
    const feedbackId = String(req.params.id || '').trim();
    const nextRead = Boolean(req.body?.read);
    const nextStatus = nextRead ? 'read' : 'unread';

    const updated = await pool.query(
      `UPDATE feedbacks SET status = $1 WHERE id = $2 RETURNING *`,
      [nextStatus, feedbackId]
    );
    if (updated.rowCount === 0) {
      return res.status(404).json({ ok: false, errorMessage: 'Không tìm thấy góp ý.' });
    }

    const row = updated.rows[0];
    if (ENV.feedbackSheetUrl && row.sheet_row_number) {
      fetch(ENV.feedbackSheetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'markRead',
          rowNumber: Number(row.sheet_row_number),
          createdAt: new Date(row.created_at).getTime(),
          message: row.message,
          read: nextRead,
        }),
      }).catch(() => {});
    }

    const items = await listAllFeedbacks();
    broadcastEvent('feedback:changed', { id: feedbackId });
    return res.json({ ok: true, items, nextStatus });
  } catch (error) {
    return next(error);
  }
});

adminRouter.delete('/feedbacks/:id', async (req, res, next) => {
  try {
    const feedbackId = String(req.params.id || '').trim();
    const deleted = await pool.query('DELETE FROM feedbacks WHERE id = $1 RETURNING *', [
      feedbackId,
    ]);
    if (deleted.rowCount === 0) {
      return res.status(404).json({ ok: false, errorMessage: 'Không tìm thấy góp ý.' });
    }

    const row = deleted.rows[0];
    if (ENV.feedbackSheetUrl && row.sheet_row_number) {
      fetch(ENV.feedbackSheetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'delete',
          rowNumber: Number(row.sheet_row_number),
          createdAt: new Date(row.created_at).getTime(),
          message: row.message,
        }),
      }).catch(() => {});
    }

    const items = await listAllFeedbacks();
    broadcastEvent('feedback:changed', { id: feedbackId });
    return res.json({ ok: true, items });
  } catch (error) {
    return next(error);
  }
});

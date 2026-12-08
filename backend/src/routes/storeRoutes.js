import crypto from 'node:crypto';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { pool, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime/sseHub.js';
import {
  mapAddressRow,
  mapCategoryRow,
  mapFeedbackRow,
  mapOrderRow,
  mapProductRow,
} from '../utils/mappers.js';

const PHONE_PATTERN = /^0\d{9}$/;
const vndFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function formatVnd(amount) {
  return vndFormatter.format(Number(amount) || 0);
}

async function listAddressesForOwner(clientOrPool, ownerPhone) {
  const { rows } = await clientOrPool.query(
    `SELECT * FROM addresses WHERE owner_phone = $1 ORDER BY is_default DESC, created_at DESC`,
    [ownerPhone]
  );
  return rows.map(mapAddressRow);
}

export const storeRouter = Router();

storeRouter.get('/catalog', async (_req, res, next) => {
  try {
    const [prodRes, catRes] = await Promise.all([
      pool.query(`SELECT * FROM products WHERE active = TRUE ORDER BY id ASC`),
      pool.query(`SELECT * FROM categories ORDER BY created_at ASC, id ASC`),
    ]);
    return res.json({
      ok: true,
      products: prodRes.rows.map(mapProductRow),
      categories: catRes.rows.map(mapCategoryRow),
    });
  } catch (error) {
    return next(error);
  }
});

storeRouter.get('/addresses', requireAuth, async (req, res, next) => {
  try {
    const addresses = await listAddressesForOwner(pool, req.user.phone);
    return res.json({ ok: true, addresses });
  } catch (error) {
    return next(error);
  }
});

storeRouter.post('/addresses', requireAuth, async (req, res, next) => {
  try {
    const cleanProvince = String(req.body?.provinceCity || '').trim();
    const cleanDetail = String(req.body?.detailAddress || '').trim();
    const cleanContactName = String(req.body?.contactName || '').trim();
    const cleanContactPhone = String(req.body?.contactPhone || '').trim();
    const shouldBeDefault = Boolean(req.body?.isDefault);

    if (!cleanProvince) {
      return res.status(400).json({
        ok: false,
        field: 'provinceCity',
        message: 'Vui lòng nhập Tỉnh/Thành phố.',
      });
    }
    if (!cleanDetail) {
      return res.status(400).json({
        ok: false,
        field: 'detailAddress',
        message: 'Vui lòng nhập Phường/Xã, tên đường, tòa nhà, số nhà.',
      });
    }
    if (!cleanContactName) {
      return res.status(400).json({
        ok: false,
        field: 'contactName',
        message: 'Vui lòng nhập họ và tên liên hệ.',
      });
    }
    if (!cleanContactPhone) {
      return res.status(400).json({
        ok: false,
        field: 'contactPhone',
        message: 'Vui lòng nhập số điện thoại liên hệ.',
      });
    }
    if (!PHONE_PATTERN.test(cleanContactPhone)) {
      return res.status(400).json({
        ok: false,
        field: 'contactPhone',
        message: 'Số điện thoại liên hệ phải gồm 10 chữ số, bắt đầu bằng 0.',
      });
    }

    const id = crypto.randomUUID();
    const outcome = await withTransaction(async client => {
      if (shouldBeDefault) {
        await client.query(`UPDATE addresses SET is_default = FALSE WHERE owner_phone = $1`, [
          req.user.phone,
        ]);
      }
      const inserted = await client.query(
        `INSERT INTO addresses (id, owner_phone, province_city, detail_address, contact_name, contact_phone, is_default)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          id,
          req.user.phone,
          cleanProvince,
          cleanDetail,
          cleanContactName,
          cleanContactPhone,
          shouldBeDefault,
        ]
      );
      const addresses = await listAddressesForOwner(client, req.user.phone);
      return { address: mapAddressRow(inserted.rows[0]), addresses };
    });

    return res.status(201).json({
      ok: true,
      ...outcome,
      message: 'Đã lưu địa chỉ mới.',
    });
  } catch (error) {
    return next(error);
  }
});

storeRouter.patch('/addresses/:id/default', requireAuth, async (req, res, next) => {
  try {
    const addressId = String(req.params.id || '').trim();
    const addresses = await withTransaction(async client => {
      const check = await client.query(
        `SELECT 1 FROM addresses WHERE id = $1 AND owner_phone = $2`,
        [addressId, req.user.phone]
      );
      if (check.rowCount === 0) return null;

      await client.query(
        `UPDATE addresses SET is_default = (id = $1) WHERE owner_phone = $2`,
        [addressId, req.user.phone]
      );
      return listAddressesForOwner(client, req.user.phone);
    });

    if (!addresses) {
      return res.status(404).json({ ok: false, message: 'Không tìm thấy địa chỉ.' });
    }
    return res.json({ ok: true, addresses });
  } catch (error) {
    return next(error);
  }
});

storeRouter.delete('/addresses/:id', requireAuth, async (req, res, next) => {
  try {
    const addressId = String(req.params.id || '').trim();
    const addresses = await withTransaction(async client => {
      const deleted = await client.query(
        `DELETE FROM addresses WHERE id = $1 AND owner_phone = $2 RETURNING is_default`,
        [addressId, req.user.phone]
      );
      if (deleted.rowCount === 0) return null;

      if (deleted.rows[0].is_default) {
        await client.query(
          `UPDATE addresses
           SET is_default = TRUE
           WHERE id = (
             SELECT id FROM addresses WHERE owner_phone = $1 ORDER BY created_at DESC LIMIT 1
           )`,
          [req.user.phone]
        );
      }
      return listAddressesForOwner(client, req.user.phone);
    });

    if (!addresses) {
      return res.status(404).json({ ok: false, message: 'Không tìm thấy địa chỉ.' });
    }
    return res.json({ ok: true, addresses });
  } catch (error) {
    return next(error);
  }
});

storeRouter.get('/orders/my', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM orders WHERE customer_phone = $1 ORDER BY created_at DESC`,
      [req.user.phone]
    );
    return res.json({ ok: true, orders: rows.map(mapOrderRow) });
  } catch (error) {
    return next(error);
  }
});

storeRouter.post('/orders', requireAuth, async (req, res, next) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ ok: false, reason: 'empty_cart', message: 'Giỏ hàng trống.' });
    }

    const addressId = String(req.body?.addressId || '').trim();
    const inlineAddr = req.body?.address;

    const outcome = await withTransaction(async client => {
      let recipientName = '';
      let recipientPhone = '';
      let shippingAddress = '';

      if (addressId) {
        const addrRes = await client.query(
          `SELECT * FROM addresses WHERE id = $1 AND owner_phone = $2`,
          [addressId, req.user.phone]
        );
        if (addrRes.rowCount > 0) {
          const addr = mapAddressRow(addrRes.rows[0]);
          recipientName = addr.contactName;
          recipientPhone = addr.contactPhone;
          shippingAddress = [addr.detailAddress, addr.provinceCity].filter(Boolean).join(', ');
        }
      }

      if (!shippingAddress && inlineAddr) {
        recipientName = String(inlineAddr.contactName || '').trim();
        recipientPhone = String(inlineAddr.contactPhone || '').trim();
        shippingAddress = String(
          inlineAddr.fullAddress ||
            [inlineAddr.detailAddress, inlineAddr.provinceCity].filter(Boolean).join(', ')
        ).trim();
      }

      if (!shippingAddress) {
        return { error: { status: 400, reason: 'missing_address', message: 'Vui lòng chọn địa chỉ giao hàng.' } };
      }

      const productIds = [...new Set(rawItems.map(item => Number(item.productId)).filter(Number.isInteger))];
      const prodRes = await client.query(
        `SELECT * FROM products WHERE id = ANY($1::int[])`,
        [productIds]
      );
      const prodMap = new Map(prodRes.rows.map(r => [Number(r.id), r]));

      const lines = [];
      const notes = [];
      const orderItems = [];
      let totalAmount = 0;

      for (const item of rawItems) {
        const pid = Number(item.productId);
        const qty = Number(item.quantity);
        const note = String(item.note || '').trim();
        const prod = prodMap.get(pid);
        if (!prod || !Number.isInteger(qty) || qty <= 0) continue;

        const unitPrice = Number(prod.price);
        const lineTotal = unitPrice * qty;
        totalAmount += lineTotal;
        if (note) notes.push(`${prod.name}: ${note}`);

        const baseLine = `${prod.name} × ${qty} · ${formatVnd(lineTotal)}`;
        lines.push(note ? `${baseLine} — ${note}` : baseLine);

        orderItems.push({
          productId: pid,
          productTitle: prod.name,
          unitPrice,
          quantity: qty,
          note,
          lineTotal,
        });
      }

      if (orderItems.length === 0) {
        return { error: { status: 400, reason: 'empty_cart', message: 'Sản phẩm trong giỏ không còn hợp lệ.' } };
      }

      const orderId = crypto.randomUUID();
      const inserted = await client.query(
        `INSERT INTO orders (
           id, customer_phone, customer_name, recipient_name, recipient_phone,
           shipping_address, note, lines, total_amount, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, 'pending')
         RETURNING *`,
        [
          orderId,
          req.user.phone,
          req.user.name || recipientName,
          recipientName,
          recipientPhone,
          shippingAddress,
          notes.join(' | '),
          JSON.stringify(lines),
          totalAmount,
        ]
      );

      for (const line of orderItems) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_title, unit_price, quantity, note, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            orderId,
            line.productId,
            line.productTitle,
            line.unitPrice,
            line.quantity,
            line.note,
            line.lineTotal,
          ]
        );
      }

      const allMyOrders = await client.query(
        `SELECT * FROM orders WHERE customer_phone = $1 ORDER BY created_at DESC`,
        [req.user.phone]
      );

      return {
        order: mapOrderRow(inserted.rows[0]),
        orders: allMyOrders.rows.map(mapOrderRow),
      };
    });

    if (outcome.error) {
      return res.status(outcome.error.status).json({
        ok: false,
        reason: outcome.error.reason,
        message: outcome.error.message,
      });
    }

    broadcastEvent('orders:changed', { orderId: outcome.order.id });
    return res.status(201).json({ ok: true, ...outcome });
  } catch (error) {
    return next(error);
  }
});

storeRouter.post('/feedbacks', async (req, res, next) => {
  try {
    const fullName = String(req.body?.fullName || '').trim() || 'Khách ghé thăm';
    const email = String(req.body?.email || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!email) {
      return res.status(400).json({
        ok: false,
        field: 'email',
        errorMessage: 'Bạn hãy nhập email để cửa hàng phản hồi.',
      });
    }
    if (!message) {
      return res.status(400).json({
        ok: false,
        field: 'message',
        errorMessage: 'Bạn hãy nhập ý kiến trước khi gửi.',
      });
    }

    const id = `fb-${crypto.randomUUID()}`;
    const { rows } = await pool.query(
      `INSERT INTO feedbacks (id, full_name, email, message, status)
       VALUES ($1, $2, $3, $4, 'unread')
       RETURNING *`,
      [id, fullName, email, message]
    );

    if (ENV.feedbackSheetUrl) {
      fetch(ENV.feedbackSheetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'create', fullName, email, message }),
      }).catch(() => {});
    }

    broadcastEvent('feedback:changed', { id });
    return res.status(201).json({
      ok: true,
      mode: 'sheet',
      feedback: mapFeedbackRow(rows[0]),
      statusMessage: 'Cảm ơn bạn! Góp ý của bạn đã được ghi nhận.',
    });
  } catch (error) {
    return next(error);
  }
});

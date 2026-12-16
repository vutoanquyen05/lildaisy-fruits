import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENV } from '../config/env.js';
import { pool, withTransaction } from './pool.js';
import { hashPassword } from '../utils/security.js';
import { INITIAL_ORDERS, INITIAL_PRODUCTS } from '../../../admin-web/src/domain/data/seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SEED_CATEGORIES = [
  { id: 'cat-occ-1', type: 'occasion', label: 'Tri ân' },
  { id: 'cat-occ-2', type: 'occasion', label: 'Thăm hỏi' },
  { id: 'cat-occ-3', type: 'occasion', label: 'Sinh nhật' },
  { id: 'cat-ori-1', type: 'origin', label: 'New Zealand' },
  { id: 'cat-ori-2', type: 'origin', label: 'Úc' },
  { id: 'cat-ori-3', type: 'origin', label: 'Mỹ' },
  { id: 'cat-ori-4', type: 'origin', label: 'Pháp' },
  { id: 'cat-ori-5', type: 'origin', label: 'Hàn Quốc' },
  { id: 'cat-ori-6', type: 'origin', label: 'Thái Lan' },
];

function normalizeRootImagePath(imagePath) {
  return String(imagePath || '')
    .trim()
    .replace(/^\.\.\/client-web\/images\//, 'images/')
    .replace(/^\.\.\/images\//, 'images/');
}

/**
 * Khởi tạo bảng PostgreSQL và nạp dữ liệu ban đầu (chỉ nạp khi bảng đang trống).
 */
export async function runMigrationsAndSeed() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const adminPasswordHash = await hashPassword(ENV.admin.password);

  return withTransaction(async client => {
    await client.query(schemaSql);
    await client.query(
      `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer'`
    );
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounts_role_check') THEN
          ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('customer', 'admin'));
        END IF;
      END $$;
    `);

    await client.query(
      `INSERT INTO accounts (phone, name, gender, role, password_hash)
       VALUES ($1, $2, 'Nữ', 'admin', $3)
       ON CONFLICT (phone) DO UPDATE SET role = 'admin'`,
      [ENV.admin.phone, ENV.admin.name, adminPasswordHash]
    );

    const { rows: catCountRows } = await client.query('SELECT COUNT(*)::int AS count FROM categories');
    if (catCountRows[0].count === 0) {
      for (const cat of SEED_CATEGORIES) {
        await client.query(
          `INSERT INTO categories (id, type, label) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [cat.id, cat.type, cat.label]
        );
      }
    }

    const { rows: prodCountRows } = await client.query('SELECT COUNT(*)::int AS count FROM products');
    if (prodCountRows[0].count === 0) {
      for (const prod of INITIAL_PRODUCTS) {
        await client.query(
          `INSERT INTO products (id, product_group, name, category, price, description, image, active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            prod.id,
            prod.group,
            prod.name,
            prod.category,
            prod.price,
            prod.description,
            normalizeRootImagePath(prod.image),
            prod.active !== false,
          ]
        );
      }
    }

    await client.query(
      `SELECT setval(
         pg_get_serial_sequence('products', 'id'),
         GREATEST((SELECT COALESCE(MAX(id), 300) FROM products), 300)
       )`
    );

    const { rows: orderCountRows } = await client.query('SELECT COUNT(*)::int AS count FROM orders');
    if (orderCountRows[0].count === 0) {
      for (const ord of INITIAL_ORDERS) {
        await client.query(
          `INSERT INTO orders (
             id, customer_phone, customer_name, recipient_name, recipient_phone,
             shipping_address, note, estimated_delivery, admin_note,
             lines, total_amount, status, created_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, to_timestamp($13 / 1000.0))`,
          [
            ord.id,
            ord.phone,
            ord.customerName,
            ord.customerName,
            ord.phone,
            ord.address || '',
            ord.note || '',
            ord.estimatedDelivery || '',
            ord.adminNote || '',
            JSON.stringify(ord.lines || []),
            ord.totalAmount,
            ord.status,
            ord.createdAt,
          ]
        );
      }
    }
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runMigrationsAndSeed()
    .then(async () => {
      const counts = await pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM categories) AS categories,
          (SELECT COUNT(*)::int FROM products) AS products,
          (SELECT COUNT(*)::int FROM orders) AS orders
      `);
      console.log('PostgreSQL migrated & seeded:', counts.rows[0]);
      await pool.end();
    })
    .catch(async err => {
      console.error('Migration failed:', err);
      await pool.end();
      process.exit(1);
    });
}

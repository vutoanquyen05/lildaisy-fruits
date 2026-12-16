-- ==========================================================================
-- Lil’Daisy Fruits — PostgreSQL Relational Schema
-- ==========================================================================

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('occasion', 'origin')),
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_type_lower_label
  ON categories (type, LOWER(label));

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  product_group TEXT NOT NULL CHECK (product_group IN ('baskets', 'boxes', 'fruits')),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_group_active
  ON products (product_group, active, id);

CREATE TABLE IF NOT EXISTS accounts (
  phone VARCHAR(15) PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT 'Nam' CHECK (gender IN ('Nam', 'Nữ')),
  role TEXT NOT NULL DEFAULT 'customer' CONSTRAINT accounts_role_check CHECK (role IN ('customer', 'admin')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  account_phone VARCHAR(15) NOT NULL
    REFERENCES accounts(phone) ON UPDATE CASCADE ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_account_phone
  ON sessions (account_phone);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id UUID PRIMARY KEY,
  phone VARCHAR(15) NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'recover', 'change_phone', 'change_password')),
  code VARCHAR(6) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_phone_purpose
  ON otp_challenges (phone, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS addresses (
  id TEXT PRIMARY KEY,
  owner_phone VARCHAR(15) NOT NULL
    REFERENCES accounts(phone) ON UPDATE CASCADE ON DELETE CASCADE,
  province_city TEXT NOT NULL,
  detail_address TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_phone VARCHAR(15) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_addresses_owner
  ON addresses (owner_phone, created_at DESC);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_phone VARCHAR(15) NOT NULL,
  customer_name TEXT NOT NULL,
  recipient_name TEXT NOT NULL DEFAULT '',
  recipient_phone VARCHAR(15) NOT NULL DEFAULT '',
  shipping_address TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  estimated_delivery TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT '',
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'delivered')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_phone
  ON orders (customer_phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status_created
  ON orders (status, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_title TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  note TEXT NOT NULL DEFAULT '',
  line_total INTEGER NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON order_items (order_id);

CREATE TABLE IF NOT EXISTS feedbacks (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT 'Khách ghé thăm',
  email TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read')),
  sheet_row_number INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedbacks_created
  ON feedbacks (created_at DESC);

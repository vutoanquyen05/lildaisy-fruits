import assert from 'node:assert/strict';
import test from 'node:test';
import { Order as AdminOrder } from '../../admin-web/src/domain/models/Order.js';
import { createApp } from '../src/app.js';
import { ENV } from '../src/config/env.js';
import { runMigrationsAndSeed } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';

test('Node.js + PostgreSQL API end-to-end integration lifecycle', async () => {
  await runMigrationsAndSeed();

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const baseUrl = `http://127.0.0.1:${port}`;

  const testPhone1 = '0991112233';
  const testPhone2 = '0991112244';
  let createdOrderId = '';
  let createdProductId = 0;
  let createdCategoryId = '';

  try {
    await pool.query('DELETE FROM accounts WHERE phone IN ($1, $2)', [testPhone1, testPhone2]);

    // 1. Health & Catalog
    const healthRes = await fetch(`${baseUrl}/api/health`).then(r => r.json());
    assert.equal(healthRes.ok, true);
    assert.equal(healthRes.database, 'postgresql');

    const catalogRes = await fetch(`${baseUrl}/api/catalog`).then(r => r.json());
    assert.equal(catalogRes.ok, true);
    assert.ok(catalogRes.products.length >= 36);
    assert.ok(catalogRes.categories.length >= 9);

    // 2. Signup + OTP + Session
    const signupOtp = await fetch(`${baseUrl}/api/auth/signup/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Khách Test PostgreSQL',
        gender: 'Nữ',
        phone: testPhone1,
        password: 'Password@123',
        confirmPassword: 'Password@123',
      }),
    }).then(r => r.json());
    assert.equal(signupOtp.ok, true);
    assert.match(signupOtp.code, /^\d{6}$/);

    const confirmRes = await fetch(`${baseUrl}/api/auth/signup/confirm-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: signupOtp.challengeId,
        code: signupOtp.code,
      }),
    }).then(r => r.json());
    assert.equal(confirmRes.ok, true);
    assert.equal(confirmRes.user.phone, testPhone1);
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${confirmRes.sessionToken}`,
    };

    const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: authHeaders }).then(r =>
      r.json()
    );
    assert.equal(meRes.user?.phone, testPhone1);

    // 3. Address CRUD in PostgreSQL (địa chỉ giao tặng người thân / bạn bè khác với chủ tài khoản)
    const recipientName = 'Người Thân Nhận Quà';
    const recipientPhone = '0905667788';
    const addrRes = await fetch(`${baseUrl}/api/addresses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provinceCity: 'TP. Hồ Chí Minh',
        detailAddress: '12 Nguyễn Trọng Tuyển, P. Cầu Kiệu',
        contactName: recipientName,
        contactPhone: recipientPhone,
        isDefault: true,
      }),
    }).then(r => r.json());
    assert.equal(addrRes.ok, true);
    assert.equal(addrRes.address.isDefault, true);

    // 4. Place Order -> PostgreSQL orders + order_items
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        addressId: addrRes.address.id,
        items: [{ productId: 1, quantity: 2, note: 'Chúc mừng' }],
      }),
    }).then(r => r.json());
    assert.equal(orderRes.ok, true);
    assert.equal(orderRes.order.totalAmount, 1_900_000);
    assert.equal(orderRes.order.status, 'pending');
    assert.equal(orderRes.order.customerName, 'Khách Test PostgreSQL');
    assert.equal(orderRes.order.phone, testPhone1);
    assert.equal(orderRes.order.recipientName, recipientName);
    assert.equal(orderRes.order.recipientPhone, recipientPhone);
    const adminOrderEntity = new AdminOrder(orderRes.order);
    assert.equal(adminOrderEntity.recipientSummary, `${recipientName} (${recipientPhone})`);
    createdOrderId = orderRes.order.id;

    // 5. Phone Change OTP -> ON UPDATE CASCADE across sessions, addresses & orders
    const phoneOtp = await fetch(`${baseUrl}/api/auth/phone-change/request-otp`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ newPhone: testPhone2 }),
    }).then(r => r.json());
    assert.equal(phoneOtp.ok, true);

    const phoneConfirm = await fetch(`${baseUrl}/api/auth/phone-change/confirm-otp`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        challengeId: phoneOtp.challengeId,
        newPhone: testPhone2,
        code: phoneOtp.code,
      }),
    }).then(r => r.json());
    assert.equal(phoneConfirm.ok, true);
    assert.equal(phoneConfirm.user.phone, testPhone2);
    assert.equal(phoneConfirm.addresses.length, 1);
    assert.equal(phoneConfirm.orders.length, 1);

    // 5b. Admin access control + Admin login
    const anonAdminRes = await fetch(`${baseUrl}/api/admin/bootstrap`);
    assert.equal(anonAdminRes.status, 401);

    const customerAdminRes = await fetch(`${baseUrl}/api/admin/bootstrap`, { headers: authHeaders });
    assert.equal(customerAdminRes.status, 403);

    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: ENV.admin.phone, password: ENV.admin.password }),
    }).then(r => r.json());
    assert.equal(adminLoginRes.ok, true);
    assert.equal(adminLoginRes.user.role, 'admin');

    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminLoginRes.sessionToken}`,
    };

    // 6. Admin confirms & delivers order -> reflected immediately for customer
    const adminConfirm = await fetch(
      `${baseUrl}/api/admin/orders/${encodeURIComponent(createdOrderId)}/confirm`,
      {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({
          estimatedDelivery: '09/12/2026 · 10:00',
          adminNote: 'Đã gói hoa tươi',
        }),
      }
    ).then(r => r.json());
    assert.equal(adminConfirm.ok, true);
    assert.equal(adminConfirm.order.status, 'approved');

    const myOrdersApproved = await fetch(`${baseUrl}/api/orders/my`, {
      headers: authHeaders,
    }).then(r => r.json());
    assert.equal(myOrdersApproved.orders[0].status, 'approved');
    assert.equal(myOrdersApproved.orders[0].estimatedDelivery, '09/12/2026 · 10:00');

    const adminDeliver = await fetch(
      `${baseUrl}/api/admin/orders/${encodeURIComponent(createdOrderId)}/deliver`,
      { method: 'PATCH', headers: adminHeaders }
    ).then(r => r.json());
    assert.equal(adminDeliver.ok, true);
    assert.equal(adminDeliver.order.status, 'delivered');

    // 7. Admin Product CRUD + Storefront active filter
    const createProd = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        group: 'baskets',
        name: 'Giỏ Kiểm Thử API',
        category: 'Dịp Thử Nghiệm API',
        price: 880000,
        description: 'Táo Envy và nho xanh.',
        image: 'images/basket/basket-1.webp',
        active: true,
      }),
    }).then(r => r.json());
    assert.equal(createProd.ok, true);
    createdProductId = createProd.product.id;
    const autoCat = createProd.categories.find(c => c.label === 'Dịp Thử Nghiệm API');
    assert.ok(autoCat);
    createdCategoryId = autoCat.id;

    const catAfterAdd = await fetch(`${baseUrl}/api/catalog`).then(r => r.json());
    assert.ok(catAfterAdd.products.some(p => p.id === createdProductId));

    // Hide product (active: false) -> hidden from storefront catalog
    const hideProd = await fetch(`${baseUrl}/api/admin/products/${createdProductId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        group: 'baskets',
        name: 'Giỏ Kiểm Thử API',
        category: 'Dịp Thử Nghiệm API',
        price: 880000,
        description: 'Táo Envy và nho xanh.',
        image: 'images/basket/basket-1.webp',
        active: false,
      }),
    }).then(r => r.json());
    assert.equal(hideProd.ok, true);

    const catAfterHide = await fetch(`${baseUrl}/api/catalog`).then(r => r.json());
    assert.equal(
      catAfterHide.products.some(p => p.id === createdProductId),
      false
    );
  } finally {
    if (createdProductId) {
      await pool.query('DELETE FROM products WHERE id = $1', [createdProductId]);
    }
    if (createdCategoryId) {
      await pool.query('DELETE FROM categories WHERE id = $1', [createdCategoryId]);
    }
    if (createdOrderId) {
      await pool.query('DELETE FROM orders WHERE id = $1', [createdOrderId]);
    }
    await pool.query('DELETE FROM accounts WHERE phone IN ($1, $2)', [testPhone1, testPhone2]);
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});

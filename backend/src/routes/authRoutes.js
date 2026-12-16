import crypto from 'node:crypto';
import { Router } from 'express';
import { pool, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime/sseHub.js';
import { mapAddressRow, mapOrderRow } from '../utils/mappers.js';
import {
  clearSessionCookie,
  generateOtpCode,
  generateSessionToken,
  hashPassword,
  SESSION_TTL_MS,
  setSessionCookie,
  verifyPassword,
} from '../utils/security.js';

const PHONE_PATTERN = /^0\d{9}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function isValidPhone(phone) {
  return PHONE_PATTERN.test(String(phone || '').trim());
}

function buildOtpHint(code) {
  return `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).`;
}

async function loadUserContext(clientOrPool, phone) {
  const [addrRes, ordRes] = await Promise.all([
    clientOrPool.query(
      `SELECT * FROM addresses WHERE owner_phone = $1 ORDER BY is_default DESC, created_at DESC`,
      [phone]
    ),
    clientOrPool.query(
      `SELECT * FROM orders WHERE customer_phone = $1 ORDER BY created_at DESC`,
      [phone]
    ),
  ]);
  return {
    addresses: addrRes.rows.map(mapAddressRow),
    orders: ordRes.rows.map(mapOrderRow),
  };
}

async function createSessionForAccount(clientOrPool, res, phone) {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await clientOrPool.query(
    `INSERT INTO sessions (token, account_phone, expires_at) VALUES ($1, $2, $3)`,
    [token, phone, expiresAt]
  );
  setSessionCookie(res, token);
  return token;
}

export const authRouter = Router();

authRouter.get('/me', async (req, res, next) => {
  try {
    if (!req.user) {
      return res.json({ ok: true, user: null, addresses: [], orders: [] });
    }
    const context = await loadUserContext(pool, req.user.phone);
    return res.json({ ok: true, user: req.user, ...context });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/signup/request-otp', async (req, res, next) => {
  try {
    const cleanPhone = String(req.body?.phone || '').trim();
    const cleanName = String(req.body?.name || '').trim();
    const cleanGender = req.body?.gender === 'Nữ' ? 'Nữ' : 'Nam';
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!isValidPhone(cleanPhone)) {
      return res.status(400).json({
        ok: false,
        field: 'phone',
        message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.',
      });
    }
    if (!password) {
      return res.status(400).json({
        ok: false,
        field: 'password',
        message: 'Vui lòng nhập mật khẩu.',
      });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({
        ok: false,
        field: 'confirm',
        message: 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.',
      });
    }

    const existing = await pool.query('SELECT 1 FROM accounts WHERE phone = $1', [cleanPhone]);
    if (existing.rowCount > 0) {
      return res.status(409).json({
        ok: false,
        field: 'phone',
        message: 'Số điện thoại này đã đăng ký. Bạn có thể chuyển sang đăng nhập.',
      });
    }

    const passwordHash = await hashPassword(password);
    const challengeId = crypto.randomUUID();
    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await pool.query(`DELETE FROM otp_challenges WHERE phone = $1 AND purpose = 'signup'`, [
      cleanPhone,
    ]);
    await pool.query(
      `INSERT INTO otp_challenges (id, phone, purpose, code, payload, expires_at)
       VALUES ($1, $2, 'signup', $3, $4::jsonb, $5)`,
      [
        challengeId,
        cleanPhone,
        code,
        JSON.stringify({ name: cleanName, gender: cleanGender, passwordHash }),
        expiresAt,
      ]
    );

    return res.json({
      ok: true,
      challengeId,
      phone: cleanPhone,
      code,
      hint: buildOtpHint(code),
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/signup/resend-otp', async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    if (!challengeId) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Phiên xác thực đăng ký đã hết hạn. Vui lòng nhập lại thông tin.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'signup'`,
      [challengeId]
    );
    if (rows.length === 0) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Phiên xác thực đăng ký đã hết hạn. Vui lòng nhập lại thông tin.',
      });
    }

    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await pool.query(
      `UPDATE otp_challenges SET code = $1, attempts = 0, expires_at = $2 WHERE id = $3`,
      [code, expiresAt, challengeId]
    );

    return res.json({
      ok: true,
      challengeId,
      phone: rows[0].phone,
      code,
      hint: buildOtpHint(code),
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/signup/confirm-otp', async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    const cleanCode = String(req.body?.code || '').trim();

    if (!challengeId) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Phiên xác thực đăng ký đã hết hạn. Vui lòng đăng ký lại.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'signup'`,
      [challengeId]
    );
    const challenge = rows[0];
    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      if (challenge) await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Mã OTP đã hết hạn. Vui lòng đăng ký lại để nhận mã mới.',
      });
    }

    const existing = await pool.query('SELECT 1 FROM accounts WHERE phone = $1', [challenge.phone]);
    if (existing.rowCount > 0) {
      await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(409).json({
        ok: false,
        expired: true,
        message: 'Số điện thoại này vừa được đăng ký. Vui lòng đăng nhập.',
      });
    }

    if (cleanCode !== challenge.code) {
      const nextAttempts = Number(challenge.attempts) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
        return res.status(400).json({
          ok: false,
          expired: true,
          message: 'Nhập sai OTP quá số lần cho phép. Vui lòng đăng ký lại.',
        });
      }
      await pool.query('UPDATE otp_challenges SET attempts = $1 WHERE id = $2', [
        nextAttempts,
        challengeId,
      ]);
      return res.status(400).json({ ok: false, expired: false, message: 'Mã OTP chưa đúng.' });
    }

    const { name = '', gender = 'Nam', passwordHash } = challenge.payload || {};
    const outcome = await withTransaction(async client => {
      await client.query(
        `INSERT INTO accounts (phone, name, gender, password_hash) VALUES ($1, $2, $3, $4)`,
        [challenge.phone, name, gender, passwordHash]
      );
      await client.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      const sessionToken = await createSessionForAccount(client, res, challenge.phone);
      const context = await loadUserContext(client, challenge.phone);
      return {
        user: { phone: challenge.phone, name, gender, role: 'customer' },
        sessionToken,
        ...context,
      };
    });

    return res.status(201).json({
      ok: true,
      ...outcome,
      message: 'Đăng ký tài khoản thành công. Số điện thoại của bạn đã được xác nhận.',
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const cleanPhone = String(req.body?.phone || '').trim();
    const password = String(req.body?.password || '');

    if (!isValidPhone(cleanPhone)) {
      return res.status(400).json({
        ok: false,
        field: 'phone',
        message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.',
      });
    }

    const { rows } = await pool.query('SELECT * FROM accounts WHERE phone = $1', [cleanPhone]);
    const account = rows[0];
    if (!account) {
      return res.status(401).json({
        ok: false,
        field: 'phone',
        message: 'Số điện thoại hoặc mật khẩu chưa đúng.',
      });
    }

    const valid = await verifyPassword(password, account.password_hash);
    if (!valid) {
      return res.status(401).json({
        ok: false,
        field: 'password',
        message: 'Số điện thoại hoặc mật khẩu chưa đúng.',
      });
    }

    const sessionToken = await createSessionForAccount(pool, res, account.phone);
    const context = await loadUserContext(pool, account.phone);

    return res.json({
      ok: true,
      user: {
        phone: account.phone,
        name: account.name,
        gender: account.gender,
        role: account.role || 'customer',
      },
      sessionToken,
      ...context,
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    if (req.sessionToken) {
      await pool.query('DELETE FROM sessions WHERE token = $1', [req.sessionToken]);
    }
    clearSessionCookie(res);
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/recover/request-otp', async (req, res, next) => {
  try {
    const cleanPhone = String(req.body?.phone || '').trim();
    if (!isValidPhone(cleanPhone)) {
      return res.status(400).json({
        ok: false,
        message: 'Vui lòng nhập số điện thoại đã đăng ký.',
      });
    }

    const existing = await pool.query('SELECT 1 FROM accounts WHERE phone = $1', [cleanPhone]);
    if (existing.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: 'Số điện thoại này chưa đăng ký tài khoản.',
      });
    }

    const challengeId = crypto.randomUUID();
    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await pool.query(`DELETE FROM otp_challenges WHERE phone = $1 AND purpose = 'recover'`, [
      cleanPhone,
    ]);
    await pool.query(
      `INSERT INTO otp_challenges (id, phone, purpose, code, expires_at)
       VALUES ($1, $2, 'recover', $3, $4)`,
      [challengeId, cleanPhone, code, expiresAt]
    );

    return res.json({
      ok: true,
      challengeId,
      code,
      hint: buildOtpHint(code),
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/recover/verify-otp', async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    const cleanPhone = String(req.body?.phone || '').trim();
    const cleanCode = String(req.body?.code || '').trim();

    if (!challengeId) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Vui lòng lấy mã OTP trước khi xác nhận.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'recover'`,
      [challengeId]
    );
    const challenge = rows[0];
    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      if (challenge) await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Mã đã hết hạn. Vui lòng lấy mã mới.',
      });
    }

    if (challenge.phone !== cleanPhone || cleanCode !== challenge.code) {
      const nextAttempts = Number(challenge.attempts) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
        return res.status(400).json({
          ok: false,
          expired: true,
          message: 'Nhập sai OTP quá số lần cho phép. Vui lòng lấy mã mới.',
        });
      }
      await pool.query('UPDATE otp_challenges SET attempts = $1 WHERE id = $2', [
        nextAttempts,
        challengeId,
      ]);
      return res.status(400).json({ ok: false, expired: false, message: 'Mã OTP chưa đúng.' });
    }

    await pool.query('UPDATE otp_challenges SET verified = TRUE WHERE id = $1', [challengeId]);
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/recover/reset-password', async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    const cleanPhone = String(req.body?.phone || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!newPassword) {
      return res.status(400).json({
        ok: false,
        expired: false,
        field: 'newPassword',
        message: 'Vui lòng nhập mật khẩu mới.',
      });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        ok: false,
        expired: false,
        field: 'confirmPassword',
        message: 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'recover'`,
      [challengeId]
    );
    const challenge = rows[0];
    if (!challenge || !challenge.verified || challenge.phone !== cleanPhone) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Phiên xác thực OTP không hợp lệ. Vui lòng lấy mã mới.',
      });
    }
    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng lấy mã OTP mới.',
      });
    }

    const passwordHash = await hashPassword(newPassword);
    await withTransaction(async client => {
      await client.query(
        `UPDATE accounts SET password_hash = $1, updated_at = NOW() WHERE phone = $2`,
        [passwordHash, cleanPhone]
      );
      await client.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
    });

    return res.json({
      ok: true,
      phone: cleanPhone,
      message:
        'Mật khẩu của bạn đã được cập nhật thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const cleanName = String(req.body?.name || '').trim();
    const cleanGender = req.body?.gender === 'Nữ' ? 'Nữ' : 'Nam';

    const { rows } = await pool.query(
      `UPDATE accounts
       SET name = $1, gender = $2, updated_at = NOW()
       WHERE phone = $3
       RETURNING phone, name, gender, role`,
      [cleanName, cleanGender, req.user.phone]
    );

    await pool.query(`UPDATE orders SET customer_name = $1 WHERE customer_phone = $2`, [
      cleanName || rows[0].name,
      req.user.phone,
    ]);
    broadcastEvent('orders:changed');

    return res.json({
      ok: true,
      user: rows[0],
      message: 'Đã cập nhật thông tin cá nhân.',
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/phone-change/request-otp', requireAuth, async (req, res, next) => {
  try {
    const cleanPhone = String(req.body?.newPhone || '').trim();
    if (!isValidPhone(cleanPhone)) {
      return res.status(400).json({
        ok: false,
        message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.',
      });
    }
    if (cleanPhone === req.user.phone) {
      return res.status(400).json({
        ok: false,
        message: 'Vui lòng nhập số điện thoại mới khác với số hiện tại.',
      });
    }

    const existing = await pool.query('SELECT 1 FROM accounts WHERE phone = $1', [cleanPhone]);
    if (existing.rowCount > 0) {
      return res.status(409).json({
        ok: false,
        message: 'Số điện thoại này đã được tài khoản khác sử dụng.',
      });
    }

    const challengeId = crypto.randomUUID();
    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await pool.query(`DELETE FROM otp_challenges WHERE phone = $1 AND purpose = 'change_phone'`, [
      req.user.phone,
    ]);
    await pool.query(
      `INSERT INTO otp_challenges (id, phone, purpose, code, payload, expires_at)
       VALUES ($1, $2, 'change_phone', $3, $4::jsonb, $5)`,
      [
        challengeId,
        req.user.phone,
        code,
        JSON.stringify({ oldPhone: req.user.phone, newPhone: cleanPhone }),
        expiresAt,
      ]
    );

    return res.json({
      ok: true,
      challengeId,
      code,
      hint: buildOtpHint(code),
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/phone-change/confirm-otp', requireAuth, async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    const cleanPhone = String(req.body?.newPhone || '').trim();
    const cleanCode = String(req.body?.code || '').trim();

    if (!challengeId) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Vui lòng bấm Gửi mã để nhận mã OTP.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'change_phone'`,
      [challengeId]
    );
    const challenge = rows[0];
    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      if (challenge) await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.',
      });
    }

    const { oldPhone, newPhone } = challenge.payload || {};
    if (oldPhone !== req.user.phone || newPhone !== cleanPhone) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Số điện thoại đã thay đổi. Vui lòng gửi lại mã.',
      });
    }
    if (!cleanCode || cleanCode !== challenge.code) {
      return res.status(400).json({ ok: false, expired: false, message: 'Mã OTP chưa đúng.' });
    }

    const duplicate = await pool.query('SELECT 1 FROM accounts WHERE phone = $1', [cleanPhone]);
    if (duplicate.rowCount > 0) {
      return res.status(409).json({
        ok: false,
        expired: false,
        message: 'Số điện thoại này đã được tài khoản khác sử dụng.',
      });
    }

    const outcome = await withTransaction(async client => {
      const updated = await client.query(
        `UPDATE accounts SET phone = $1, updated_at = NOW()
         WHERE phone = $2
         RETURNING phone, name, gender, role`,
        [cleanPhone, req.user.phone]
      );
      await client.query(`UPDATE orders SET customer_phone = $1 WHERE customer_phone = $2`, [
        cleanPhone,
        req.user.phone,
      ]);
      await client.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      const context = await loadUserContext(client, cleanPhone);
      return { user: updated.rows[0], ...context };
    });

    broadcastEvent('orders:changed');
    return res.json({
      ok: true,
      ...outcome,
      message: 'Đã xác nhận OTP và cập nhật số điện thoại mới.',
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/password-change/request-otp', requireAuth, async (req, res, next) => {
  try {
    const challengeId = crypto.randomUUID();
    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await pool.query(
      `DELETE FROM otp_challenges WHERE phone = $1 AND purpose = 'change_password'`,
      [req.user.phone]
    );
    await pool.query(
      `INSERT INTO otp_challenges (id, phone, purpose, code, expires_at)
       VALUES ($1, $2, 'change_password', $3, $4)`,
      [challengeId, req.user.phone, code, expiresAt]
    );

    return res.json({
      ok: true,
      challengeId,
      code,
      hint: buildOtpHint(code),
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/password-change/verify-otp', requireAuth, async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    const cleanCode = String(req.body?.code || '').trim();

    if (!challengeId) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Vui lòng bấm Gửi mã để nhận mã OTP.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'change_password'`,
      [challengeId]
    );
    const challenge = rows[0];
    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      if (challenge) await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.',
      });
    }

    if (challenge.phone !== req.user.phone || cleanCode !== challenge.code) {
      return res.status(400).json({ ok: false, expired: false, message: 'Mã OTP chưa đúng.' });
    }

    await pool.query('UPDATE otp_challenges SET verified = TRUE WHERE id = $1', [challengeId]);
    return res.json({
      ok: true,
      message: 'Xác nhận OTP thành công. Bạn có thể nhập mật khẩu mới.',
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/password-change/confirm', requireAuth, async (req, res, next) => {
  try {
    const challengeId = String(req.body?.challengeId || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!newPassword) {
      return res.status(400).json({
        ok: false,
        expired: false,
        field: 'newPassword',
        message: 'Vui lòng nhập mật khẩu mới.',
      });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        ok: false,
        expired: false,
        field: 'confirmPassword',
        message: 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.',
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM otp_challenges WHERE id = $1 AND purpose = 'change_password'`,
      [challengeId]
    );
    const challenge = rows[0];
    if (!challenge || !challenge.verified || challenge.phone !== req.user.phone) {
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Vui lòng gửi và xác nhận OTP trước khi đổi mật khẩu.',
      });
    }
    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
      return res.status(400).json({
        ok: false,
        expired: true,
        message: 'Phiên xác thực OTP đã hết hạn. Vui lòng gửi lại mã mới.',
      });
    }

    const passwordHash = await hashPassword(newPassword);
    await withTransaction(async client => {
      await client.query(
        `UPDATE accounts SET password_hash = $1, updated_at = NOW() WHERE phone = $2`,
        [passwordHash, req.user.phone]
      );
      await client.query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]);
    });

    return res.json({
      ok: true,
      message: 'Mật khẩu tài khoản của bạn đã được thay đổi thành công.',
    });
  } catch (error) {
    return next(error);
  }
});

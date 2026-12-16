import { pool } from '../db/pool.js';
import { parseCookies, SESSION_COOKIE_NAME } from '../utils/security.js';

function extractSessionToken(req) {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

/**
 * Đính kèm thông tin người dùng hiện tại từ bảng sessions + accounts trong PostgreSQL.
 */
export async function attachSessionUser(req, _res, next) {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      req.user = null;
      req.sessionToken = null;
      return next();
    }

    const { rows } = await pool.query(
      `SELECT a.phone, a.name, a.gender, a.role
       FROM sessions s
       JOIN accounts a ON a.phone = s.account_phone
       WHERE s.token = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [token]
    );

    if (rows.length === 0) {
      req.user = null;
      req.sessionToken = null;
      return next();
    }

    req.user = {
      phone: rows[0].phone,
      name: rows[0].name,
      gender: rows[0].gender,
      role: rows[0].role || 'customer',
    };
    req.sessionToken = token;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      reason: 'unauthenticated',
      message: 'Bạn cần đăng nhập để thực hiện thao tác này.',
    });
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      reason: 'unauthenticated',
      errorMessage: 'Vui lòng đăng nhập tài khoản quản trị.',
      message: 'Vui lòng đăng nhập tài khoản quản trị.',
    });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      ok: false,
      reason: 'forbidden',
      errorMessage: 'Tài khoản của bạn không có quyền truy cập trang quản lý.',
      message: 'Tài khoản của bạn không có quyền truy cập trang quản lý.',
    });
  }
  return next();
}

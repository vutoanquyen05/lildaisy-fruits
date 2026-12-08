import pg from 'pg';
import { ENV } from '../config/env.js';

const { Pool } = pg;

export const pool = new Pool({
  host: ENV.pg.host,
  port: ENV.pg.port,
  database: ENV.pg.database,
  user: ENV.pg.user,
  password: ENV.pg.password,
  max: 15,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

/**
 * Chạy khối truy vấn trong một giao dịch ACID an toàn (tự COMMIT hoặc ROLLBACK).
 * @template T
 * @param {(client: pg.PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabaseHealth() {
  const { rows } = await pool.query('SELECT NOW() AS server_time');
  return rows[0]?.server_time || null;
}

import mysql from 'mysql2/promise';
import { config } from '../config/index.js';

function buildPoolOptions() {
  const db = config.database;
  if (!db.database?.trim()) {
    throw new Error(
      'MySQL database is not configured. Set MYSQL_DATABASE (or MYSQL_DB) in .env'
    );
  }
  return {
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    database: db.database.trim(),
    ...(db.ssl ? { ssl: {} } : {}),
  };
}

export const pool = mysql.createPool({
  ...buildPoolOptions(),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
});

export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

export async function execute(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result;
}

export function isDuplicateKeyError(err) {
  return err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062;
}

export async function endPool() {
  await pool.end();
}

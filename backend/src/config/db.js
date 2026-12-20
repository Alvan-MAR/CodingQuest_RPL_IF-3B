const { Pool } = require('pg');

const hasPass = typeof process.env.DB_PASSWORD === 'string' && process.env.DB_PASSWORD.length > 0;
const pref = (process.env.STORAGE_MODE || 'auto').toLowerCase();

let pool = null;
let activeMode = 'memory';

async function initDatabase() {
  if (pref === 'memory' || (pref === 'auto' && !hasPass)) {
    activeMode = 'memory';
    console.log('[DB] Mode IN-MEMORY seed aktif (aman untuk demo lokal).');
    return activeMode;
  }
  pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'codingquest',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    max: 15,
    connectionTimeoutMillis: 3000
  });
  try {
    await pool.query('SELECT 1');
    activeMode = 'postgres';
    console.log('[DB] Terhubung ke PostgreSQL.');
  } catch (err) {
    if (pref === 'postgres') throw err;
    console.warn(`[DB] PostgreSQL belum aktif (${err.message}) -> fallback IN-MEMORY.`);
    await pool.end().catch(() => {});
    pool = null;
    activeMode = 'memory';
  }
  return activeMode;
}

module.exports = { initDatabase, getPool: () => pool, getStorageMode: () => activeMode };
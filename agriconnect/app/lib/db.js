// app/lib/db.js
// Singleton pg Pool — shared across all API routes
// Uses DATABASE_URL from .env.local

import { Pool } from 'pg';

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });

    pool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error', err);
    });
  }
  return pool;
}

export default getPool();

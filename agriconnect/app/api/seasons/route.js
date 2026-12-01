// app/api/seasons/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query('SELECT * FROM seasons ORDER BY year DESC, name');
    return NextResponse.json({ seasons: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

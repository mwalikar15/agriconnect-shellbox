// app/api/directories/soil-labs/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET() {
  try {
    const res = await pool.query('SELECT * FROM soil_test_labs ORDER BY distance_km NULLS LAST, name');
    return NextResponse.json({ labs: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

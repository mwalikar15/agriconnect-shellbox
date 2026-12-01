// app/api/land-records/[farmerId]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET(request, { params }) {
  const { farmerId } = await params;
  try {
    const res = await pool.query(`
      SELECT * FROM land_records WHERE farmer_id = $1 ORDER BY created_at DESC
    `, [farmerId]);
    return NextResponse.json({ land_records: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

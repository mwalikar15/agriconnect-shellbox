// app/api/directories/equipment/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET() {
  try {
    const res = await pool.query('SELECT * FROM equipment_providers ORDER BY distance_km NULLS LAST, name');
    return NextResponse.json({ equipment: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

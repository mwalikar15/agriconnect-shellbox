// app/api/crops/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(
      'SELECT id, name, scientific_name, variety, crop_family FROM crops ORDER BY name'
    );
    return NextResponse.json({ crops: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// app/api/agro-waste/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const farmer_id = searchParams.get('farmer_id');
  let where = farmer_id ? 'WHERE aw.farmer_id = $1' : 'WHERE 1=1';
  const params = farmer_id ? [farmer_id] : [];

  try {
    const res = await pool.query(`
      SELECT aw.*, fa.name AS farmer_name, fa.village AS farmer_village
      FROM agro_waste_records aw
      LEFT JOIN farmers fa ON fa.id = aw.farmer_id
      ${where}
      ORDER BY aw.created_at DESC
    `, params);
    return NextResponse.json({ waste: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { farmer_id, waste_type, quantity, unit, available_from, available_to, village } = body;
  if (!waste_type) return NextResponse.json({ error: 'waste_type required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO agro_waste_records (farmer_id, waste_type, quantity, unit, available_from, available_to, village)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
    `, [farmer_id, waste_type, quantity, unit || 'quintal', available_from, available_to, village]);
    return NextResponse.json({ waste: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

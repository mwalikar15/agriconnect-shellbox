// app/api/fpos/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT f.*,
        COUNT(DISTINCT fl.farmer_id) AS farmer_count
      FROM fpos f
      LEFT JOIN farmer_fpo_links fl ON fl.fpo_id = f.id AND fl.status = 'active'
      GROUP BY f.id
      ORDER BY f.name
    `);
    return NextResponse.json({ fpos: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { name, registration_no, address, state, district, contact_person, contact_phone } = body;
  if (!name?.trim()) return NextResponse.json({ error: 'Name is required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO fpos (name, registration_no, address, state, district, contact_person, contact_phone)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
    `, [name, registration_no, address, state, district, contact_person, contact_phone]);
    return NextResponse.json({ fpo: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

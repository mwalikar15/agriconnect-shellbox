// app/api/pop-library/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT p.*, c.name AS crop_name, u.name AS uploaded_by_name
      FROM crop_pop_content p
      LEFT JOIN crops c ON c.id = p.crop_id
      LEFT JOIN users u ON u.id = p.uploaded_by
      WHERE p.pop_name IS NOT NULL
      ORDER BY p.created_at DESC
    `);
    return NextResponse.json({ pops: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { crop_id, pop_name, headers, rows, file_name, uploaded_by } = body;
  if (!pop_name || !crop_id) return NextResponse.json({ error: 'crop_id and pop_name required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO crop_pop_content (crop_id, pop_name, headers, rows, file_name, uploaded_by, upload_date)
      VALUES ($1,$2,$3,$4,$5,$6,CURRENT_DATE) RETURNING *
    `, [crop_id, pop_name, JSON.stringify(headers || []), JSON.stringify(rows || []), file_name, uploaded_by || null]);
    return NextResponse.json({ pop: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

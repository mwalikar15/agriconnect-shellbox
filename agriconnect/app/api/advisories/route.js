// app/api/advisories/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT a.*, c.name AS crop_name
      FROM pest_disease_advisories a
      LEFT JOIN crops c ON c.id = a.crop_id
      ORDER BY a.severity DESC, a.created_at DESC
    `);
    return NextResponse.json({ advisories: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { crop_id, title, symptoms, remedy, severity, region_tags, active_window_start, active_window_end } = body;
  if (!title) return NextResponse.json({ error: 'title required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO pest_disease_advisories (crop_id, title, symptoms, remedy, severity, region_tags, active_window_start, active_window_end)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [crop_id, title, symptoms, remedy, severity || 'Medium',
        JSON.stringify(region_tags || []), active_window_start, active_window_end]);
    return NextResponse.json({ advisory: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

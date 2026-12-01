// app/api/education/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT e.*, c.name AS crop_name
      FROM education_content e
      LEFT JOIN crops c ON c.id = e.crop_id
      ORDER BY e.views DESC
    `);
    return NextResponse.json({ content: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { title, crop_id, content_type, author, duration, read_time, description, media_url } = body;
  if (!title) return NextResponse.json({ error: 'title required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO education_content (title, crop_id, content_type, author, duration, read_time, description, media_url)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [title, crop_id, content_type || 'article', author, duration, read_time, description, media_url]);
    return NextResponse.json({ content: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

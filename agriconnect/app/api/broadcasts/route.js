// app/api/broadcasts/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT b.*, u.name AS sent_by_name
      FROM broadcast_messages b
      LEFT JOIN users u ON u.id = b.sent_by
      ORDER BY b.created_at DESC
    `);
    return NextResponse.json({ broadcasts: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { body: msgBody, channel, filter_criteria, sent_by, recipient_count } = body;
  if (!msgBody) return NextResponse.json({ error: 'body required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO broadcast_messages (body, channel, filter_criteria, sent_by, sent_at, recipient_count, status)
      VALUES ($1,$2,$3,$4,now(),$5,'sent') RETURNING *
    `, [msgBody, channel || 'sms', JSON.stringify(filter_criteria || {}), sent_by, recipient_count || 0]);
    return NextResponse.json({ broadcast: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

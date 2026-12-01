// app/api/support-tickets/[id]/resolve/route.js
import { NextResponse } from 'next/server';
import pool from '../../../../lib/db';

export async function POST(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query(`
      UPDATE support_tickets SET status='Resolved', resolved_at=now()
      WHERE id=$1 RETURNING *
    `, [id]);
    if (!res.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ ticket: res.rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

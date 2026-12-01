// app/api/support-tickets/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT st.*,
        u.name AS asked_by_name, u.email AS asked_by_email, u.role AS asked_by_role,
        COUNT(ta.id) AS answer_count
      FROM support_tickets st
      LEFT JOIN users u ON u.id = st.asked_by_user_id
      LEFT JOIN ticket_answers ta ON ta.ticket_id = st.id
      GROUP BY st.id, u.id
      ORDER BY st.created_at DESC
    `);
    return NextResponse.json({ tickets: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { question, category, asked_by_user_id, asked_by_farmer_id } = body;
  if (!question?.trim()) return NextResponse.json({ error: 'question required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO support_tickets (question, category, asked_by_user_id, asked_by_farmer_id, status)
      VALUES ($1,$2,$3,$4,'Open') RETURNING *
    `, [question, category || 'General', asked_by_user_id || null, asked_by_farmer_id || null]);
    return NextResponse.json({ ticket: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

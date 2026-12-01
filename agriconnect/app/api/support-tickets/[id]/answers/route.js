// app/api/support-tickets/[id]/answers/route.js
import { NextResponse } from 'next/server';
import pool from '../../../../lib/db';

export async function GET(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query(`
      SELECT ta.*, u.name AS author_name, u.email AS author_email, u.role AS author_role
      FROM ticket_answers ta
      LEFT JOIN users u ON u.id = ta.author_id
      WHERE ta.ticket_id = $1
      ORDER BY ta.created_at ASC
    `, [id]);
    return NextResponse.json({ answers: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  const { id } = await params;
  const body = await request.json();
  const { answer_text, author_id } = body;
  if (!answer_text?.trim()) return NextResponse.json({ error: 'answer_text required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO ticket_answers (ticket_id, author_id, answer_text)
      VALUES ($1,$2,$3) RETURNING *
    `, [id, author_id || null, answer_text]);
    return NextResponse.json({ answer: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

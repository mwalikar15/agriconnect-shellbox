// app/api/pop-library/[id]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function DELETE(request, { params }) {
  const { id } = await params;
  try {
    await pool.query('DELETE FROM crop_pop_content WHERE id = $1', [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

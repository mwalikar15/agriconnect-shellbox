// app/api/farmer-crop-seasons/[id]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function DELETE(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query(
      'DELETE FROM farmer_crop_seasons WHERE id = $1 RETURNING id',
      [id]
    );
    if (!res.rows.length) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

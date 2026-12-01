// app/api/fpos/[id]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET(request, { params }) {
  const { id } = await params;
  try {
    const fpoRes = await pool.query(`
      SELECT f.*, COUNT(DISTINCT fl.farmer_id) AS farmer_count
      FROM fpos f
      LEFT JOIN farmer_fpo_links fl ON fl.fpo_id = f.id AND fl.status = 'active'
      WHERE f.id = $1
      GROUP BY f.id
    `, [id]);

    if (!fpoRes.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const farmersRes = await pool.query(`
      SELECT DISTINCT ON (fa.id) fa.id, fa.name, fa.phone_number AS phone, fa.village, fa.district, fa.state,
             fa.latitude, fa.longitude,
             fa.profile_completeness AS completeness, fa.created_at
      FROM farmers fa
      JOIN farmer_fpo_links fl ON fl.farmer_id = fa.id AND fl.status = 'active'
      WHERE fl.fpo_id = $1
      ORDER BY fa.id, fa.name
    `, [id]);

    const produceRes = await pool.query(`
      SELECT pr.quantity, pr.unit, pr.quality_grade, c.name AS crop_name
      FROM produce_records pr
      JOIN crops c ON c.id = pr.crop_id
      WHERE pr.fpo_id = $1
      ORDER BY pr.created_at DESC
    `, [id]);

    return NextResponse.json({
      fpo: fpoRes.rows[0],
      farmers: farmersRes.rows,
      produce: produceRes.rows,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query('DELETE FROM fpos WHERE id = $1 RETURNING id', [id]);
    if (res.rowCount === 0) {
      return NextResponse.json({ error: 'FPO not found' }, { status: 404 });
    }
    return NextResponse.json({ message: 'FPO deleted successfully' });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

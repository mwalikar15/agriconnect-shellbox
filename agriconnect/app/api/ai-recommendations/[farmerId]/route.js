// app/api/ai-recommendations/[farmerId]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET(request, { params }) {
  const { farmerId } = await params;
  try {
    const res = await pool.query(`
      SELECT ar.*, c.name AS crop_name
      FROM ai_recommendations ar
      LEFT JOIN crops c ON c.id = ar.crop_id
      WHERE ar.farmer_id = $1
      ORDER BY ar.generated_at DESC
    `, [farmerId]);
    return NextResponse.json({ recommendations: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

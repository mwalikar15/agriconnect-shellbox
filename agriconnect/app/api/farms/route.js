// app/api/farms/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const farmer_id = searchParams.get('farmer_id');

  if (!farmer_id) {
    return NextResponse.json({ error: 'farmer_id is required' }, { status: 400 });
  }

  try {
    const res = await pool.query(`
      SELECT
        id, name, area_acres, latitude, longitude, village, district, state, created_at,
        ST_AsGeoJSON(center)   AS center_geojson,
        ST_AsGeoJSON(boundary) AS boundary_geojson
      FROM farms
      WHERE farmer_id = $1
      ORDER BY created_at DESC
    `, [farmer_id]);
    return NextResponse.json({ farms: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { farmer_id, name, area_acres, latitude, longitude, village, district, state } = body;

  if (!farmer_id) {
    return NextResponse.json({ error: 'farmer_id is required' }, { status: 400 });
  }

  try {
    const res = await pool.query(`
      INSERT INTO farms (farmer_id, name, area_acres, latitude, longitude, village, district, state)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, name, area_acres, latitude, longitude, village, district, state, created_at
    `, [farmer_id, name || null, area_acres || null, latitude || null, longitude || null, village || null, district || null, state || null]);
    return NextResponse.json({ farm: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

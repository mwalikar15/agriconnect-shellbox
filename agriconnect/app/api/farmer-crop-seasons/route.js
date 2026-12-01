// app/api/farmer-crop-seasons/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const farmer_id = searchParams.get('farmer_id');
  const season_id = searchParams.get('season_id');

  let where = 'WHERE 1=1';
  const params = [];
  let i = 1;
  if (farmer_id) { where += ` AND fcs.farmer_id = $${i}`; params.push(farmer_id); i++; }
  if (season_id) { where += ` AND fcs.season_id = $${i}`; params.push(season_id); i++; }

  try {
    const res = await pool.query(`
      SELECT fcs.*,
             c.name AS crop_name, c.scientific_name, c.variety, c.crop_family,
             s.name AS season_name, s.year AS season_year,
             f.name AS farm_name, f.area_acres AS farm_area_acres
      FROM farmer_crop_seasons fcs
      JOIN crops c ON c.id = fcs.crop_id
      JOIN seasons s ON s.id = fcs.season_id
      LEFT JOIN farms f ON f.id = fcs.farm_id
      ${where}
      ORDER BY s.year DESC, s.name, c.name
    `, params);
    return NextResponse.json({ crop_seasons: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { farmer_id, crop_id, season_id, farm_id, area_acres, sowing_date, status } = body;
  if (!farmer_id || !crop_id || !season_id) {
    return NextResponse.json({ error: 'farmer_id, crop_id, season_id required' }, { status: 400 });
  }
  try {
    const res = await pool.query(`
      INSERT INTO farmer_crop_seasons (farmer_id, crop_id, season_id, farm_id, area_acres, sowing_date, status)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
    `, [farmer_id, crop_id, season_id, farm_id || null, area_acres || null, sowing_date || null, status || 'planned']);
    return NextResponse.json({ crop_season: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

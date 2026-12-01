// app/api/produce/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const fpo_id = searchParams.get('fpo_id');
  const farmer_id = searchParams.get('farmer_id');
  const crop_id = searchParams.get('crop_id');

  let where = 'WHERE 1=1';
  const params = [];
  let i = 1;
  if (fpo_id) { where += ` AND pr.fpo_id = $${i}`; params.push(fpo_id); i++; }
  if (farmer_id) { where += ` AND pr.farmer_id = $${i}`; params.push(farmer_id); i++; }
  if (crop_id) { where += ` AND pr.crop_id = $${i}`; params.push(crop_id); i++; }

  try {
    const res = await pool.query(`
      SELECT pr.*, c.name AS crop_name, s.name AS season_name, s.year AS season_year,
             fa.name AS farmer_name, fpo.name AS fpo_name
      FROM produce_records pr
      JOIN crops c ON c.id = pr.crop_id
      LEFT JOIN seasons s ON s.id = pr.season_id
      LEFT JOIN farmers fa ON fa.id = pr.farmer_id
      LEFT JOIN fpos fpo ON fpo.id = pr.fpo_id
      ${where}
      ORDER BY pr.created_at DESC
    `, params);
    return NextResponse.json({ produce: res.rows });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { farmer_id, fpo_id, crop_id, season_id, quantity, unit, quality_grade, harvested_on, available_from, source, village } = body;
  if (!crop_id || !quantity) return NextResponse.json({ error: 'crop_id and quantity required' }, { status: 400 });

  try {
    const res = await pool.query(`
      INSERT INTO produce_records (farmer_id, fpo_id, crop_id, season_id, quantity, unit, quality_grade, harvested_on, available_from, source, village)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *
    `, [farmer_id, fpo_id, crop_id, season_id, quantity, unit || 'quintal', quality_grade, harvested_on, available_from, source || 'farmer', village]);
    return NextResponse.json({ produce: res.rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

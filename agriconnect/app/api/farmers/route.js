// app/api/farmers/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search') || '';
  const state = searchParams.get('state') || '';
  const district = searchParams.get('district') || '';
  const fpo_id = searchParams.get('fpo_id') || '';
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const offset = (page - 1) * limit;

  let where = 'WHERE 1=1';
  const params = [];
  let i = 1;

  if (search) {
    where += ` AND (f.name ILIKE $${i} OR f.phone_number ILIKE $${i} OR f.village ILIKE $${i})`;
    params.push(`%${search}%`); i++;
  }
  if (state) { where += ` AND f.state = $${i}`; params.push(state); i++; }
  if (district) { where += ` AND f.district = $${i}`; params.push(district); i++; }
  if (fpo_id) {
    where += ` AND EXISTS (SELECT 1 FROM farmer_fpo_links fl WHERE fl.farmer_id=f.id AND fl.fpo_id=$${i} AND fl.status='active')`;
    params.push(fpo_id); i++;
  }

  try {
    const countRes = await pool.query(
      `SELECT COUNT(*) FROM farmers f ${where}`, params
    );
    const total = parseInt(countRes.rows[0].count);

    const res = await pool.query(`
      SELECT
        f.id, f.name, f.phone_number AS phone, f.village, f.district, f.state,
        f.address, f.latitude, f.longitude, f.profile_completeness AS completeness, f.created_at,
        fa.aadhaar_masked,
        fpo.id AS fpo_id, fpo.name AS fpo_name
      FROM farmers f
      LEFT JOIN LATERAL (
        SELECT aadhaar_masked FROM farmer_aadhaar WHERE farmer_id = f.id ORDER BY created_at DESC LIMIT 1
      ) fa ON true
      LEFT JOIN LATERAL (
        SELECT fpo_id FROM farmer_fpo_links WHERE farmer_id = f.id AND status = 'active' ORDER BY created_at DESC LIMIT 1
      ) fl ON true
      LEFT JOIN fpos fpo ON fpo.id = fl.fpo_id
      ${where}
      ORDER BY f.created_at DESC
      LIMIT $${i} OFFSET $${i+1}
    `, [...params, limit, offset]);

    return NextResponse.json({ farmers: res.rows, total, page, limit });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json();
  const { name, phone, village, district, state, address, aadhaar, aadhaar_consent, fpo_id } = body;

  if (!name?.trim()) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  if (!phone?.trim()) return NextResponse.json({ error: 'Phone is required' }, { status: 400 });
  if (!/^\d{10}$/.test(phone)) return NextResponse.json({ error: 'Invalid phone number' }, { status: 400 });

  const filledFields = [name, phone, village, district, state, address, aadhaar].filter(Boolean).length;
  const completeness = Math.round((filledFields / 7) * 100);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const res = await client.query(`
      INSERT INTO farmers (name, phone_number, village, district, state, address, profile_completeness)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
    `, [name.trim(), phone.trim(), village, district, state, address, completeness]);

    const farmer = res.rows[0];

    if (aadhaar && aadhaar_consent) {
      await client.query(`
        INSERT INTO farmer_aadhaar (farmer_id, aadhaar_masked, consent_given, consent_at)
        VALUES ($1, $2, true, now())
      `, [farmer.id, 'XXXX-XXXX-' + aadhaar.slice(-4)]);
    }

    if (fpo_id) {
      await client.query(`
        INSERT INTO farmer_fpo_links (farmer_id, fpo_id, status) VALUES ($1,$2,'active')
        ON CONFLICT DO NOTHING
      `, [farmer.id, fpo_id]);
    }

    await client.query('COMMIT');
    return NextResponse.json({ farmer }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return NextResponse.json({ error: 'Phone number already registered' }, { status: 409 });
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  } finally {
    client.release();
  }
}

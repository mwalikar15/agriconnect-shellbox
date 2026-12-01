// app/api/farmers/[id]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query(`
      SELECT
        f.id, f.name, f.phone_number AS phone, f.village, f.district, f.state,
        f.address, f.pin_code, f.latitude, f.longitude, f.profile_completeness AS completeness, f.created_at, f.updated_at,
        fa.aadhaar_masked,
        fpo.id AS fpo_id, fpo.name AS fpo_name,
        fpo.district AS fpo_district, fpo.state AS fpo_state
      FROM farmers f
      LEFT JOIN farmer_aadhaar fa ON fa.farmer_id = f.id
      LEFT JOIN farmer_fpo_links fl ON fl.farmer_id = f.id AND fl.status = 'active'
      LEFT JOIN fpos fpo ON fpo.id = fl.fpo_id
      WHERE f.id = $1
    `, [id]);

    if (!res.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    // Crop seasons
    const csRes = await pool.query(`
      SELECT fcs.*,
             c.name AS crop_name, c.scientific_name, c.variety, c.crop_family,
             s.name AS season_name, s.year AS season_year,
             f.name AS farm_name, f.area_acres AS farm_area_acres
      FROM farmer_crop_seasons fcs
      JOIN crops c ON c.id = fcs.crop_id
      JOIN seasons s ON s.id = fcs.season_id
      LEFT JOIN farms f ON f.id = fcs.farm_id
      WHERE fcs.farmer_id = $1
      ORDER BY s.year DESC, s.name
    `, [id]);

    // Produce
    const produceRes = await pool.query(`
      SELECT pr.*, c.name AS crop_name, s.name AS season_name, s.year AS season_year
      FROM produce_records pr
      JOIN crops c ON c.id = pr.crop_id
      LEFT JOIN seasons s ON s.id = pr.season_id
      WHERE pr.farmer_id = $1
      ORDER BY pr.harvested_on DESC NULLS LAST
    `, [id]);

    return NextResponse.json({
      farmer: res.rows[0],
      crop_seasons: csRes.rows,
      produce: produceRes.rows,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  const { id } = await params;
  const body = await request.json();
  const { name, phone, village, district, state, address, pin_code, fpo_id } = body;

  try {
    const filledFields = [name, phone, village, district, state, address].filter(Boolean).length;
    const completeness = Math.round((filledFields / 7) * 100);

    const res = await pool.query(`
      UPDATE farmers SET
        name=$1, phone_number=$2, village=$3, district=$4, state=$5,
        address=$6, pin_code=$7, profile_completeness=$8, updated_at=now()
      WHERE id=$9 RETURNING *
    `, [name, phone, village, district, state, address, pin_code, completeness, id]);

    if (!res.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (fpo_id !== undefined) {
      await pool.query(`UPDATE farmer_fpo_links SET status='inactive' WHERE farmer_id=$1`, [id]);
      if (fpo_id) {
        await pool.query(`
          INSERT INTO farmer_fpo_links (farmer_id, fpo_id, status) VALUES ($1,$2,'active')
          ON CONFLICT (farmer_id, fpo_id) DO UPDATE SET status='active'
        `, [id, fpo_id]);
      }
    }

    return NextResponse.json({ farmer: res.rows[0] });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

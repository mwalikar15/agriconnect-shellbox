// app/api/schemes/route.js
import { NextResponse } from 'next/server';
import pool from '../../lib/db';

export async function GET() {
  try {
    const res = await pool.query('SELECT * FROM govt_schemes WHERE active = true ORDER BY created_at DESC');
    
    // Map db schema to what the frontend expects
    const schemes = res.rows.map(row => ({
      id: row.id,
      name: row.name,
      provider: row.provider,
      description: row.description,
      amount: row.amount,
      eligible_states: row.eligibility_rules?.eligible_states || ['All'],
      max_land_acres: row.eligibility_rules?.max_land_acres || 9999,
      region_tags: row.region_tags || []
    }));
    
    return NextResponse.json({ schemes });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const data = await request.json();
    const eligibility_rules = {
      eligible_states: data.eligible_states || ['All'],
      max_land_acres: data.max_land_acres ? parseFloat(data.max_land_acres) : 9999
    };
    
    const res = await pool.query(`
      INSERT INTO govt_schemes (name, provider, description, amount, eligibility_rules)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [data.name, data.provider, data.description, data.amount, JSON.stringify(eligibility_rules)]);
    
    return NextResponse.json({ scheme: res.rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

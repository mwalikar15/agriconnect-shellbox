// app/api/dashboard/stats/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET() {
  try {
    const [farmersRes, fposRes, produceRes, ticketsRes, wasteRes] = await Promise.all([
      pool.query('SELECT COUNT(*) AS total FROM farmers'),
      pool.query('SELECT COUNT(*) AS total FROM fpos'),
      pool.query('SELECT COALESCE(SUM(quantity),0) AS total_qty, COUNT(*) AS total_records FROM produce_records'),
      pool.query("SELECT COUNT(*) FILTER (WHERE status='Open') AS open, COUNT(*) AS total FROM support_tickets"),
      pool.query('SELECT COALESCE(SUM(quantity),0) AS total FROM agro_waste_records'),
    ]);

    const stateRes = await pool.query(`
      SELECT state, COUNT(*) AS count
      FROM farmers
      WHERE state IS NOT NULL
      GROUP BY state
    `);

    const cropRes = await pool.query(`
      SELECT c.name, COUNT(fcs.id) AS count
      FROM farmer_crop_seasons fcs
      JOIN crops c ON c.id = fcs.crop_id
      GROUP BY c.name
      ORDER BY count DESC LIMIT 5
    `);

    const monthlyRes = await pool.query(`
      SELECT
        TO_CHAR(created_at, 'Mon YYYY') AS month,
        COUNT(*) AS count
      FROM farmers
      WHERE created_at >= now() - INTERVAL '6 months'
      GROUP BY month, DATE_TRUNC('month', created_at)
      ORDER BY DATE_TRUNC('month', created_at)
    `);

    return NextResponse.json({
      total_farmers: parseInt(farmersRes.rows[0].total),
      total_fpos: parseInt(fposRes.rows[0].total),
      total_produce_qty: parseFloat(produceRes.rows[0].total_qty),
      total_produce_records: parseInt(produceRes.rows[0].total_records),
      open_tickets: parseInt(ticketsRes.rows[0].open),
      total_tickets: parseInt(ticketsRes.rows[0].total),
      total_waste_qty: parseFloat(wasteRes.rows[0].total),
      farmers_by_state: stateRes.rows,
      top_crops: cropRes.rows,
      monthly_registrations: monthlyRes.rows,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

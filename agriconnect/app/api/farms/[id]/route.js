// app/api/farms/[id]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query(`
      SELECT
        id, name, area_acres, latitude, longitude, village, district, state, created_at,
        ST_AsGeoJSON(center)   AS center_geojson,
        ST_AsGeoJSON(boundary) AS boundary_geojson
      FROM farms
      WHERE id = $1
    `, [id]);

    if (!res.rows.length) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ farm: res.rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const body = await request.json();
  const { center_geojson, boundary_geojson, latitude, longitude } = body;

  try {
    // Build SET clauses dynamically so we only overwrite what's sent
    const setClauses = [];
    const values = [id];
    let i = 2;

    if (center_geojson !== undefined) {
      setClauses.push(
        center_geojson
          ? `center = ST_SetSRID(ST_GeomFromGeoJSON($${i}::text), 4326)`
          : `center = NULL`
      );
      if (center_geojson) { values.push(center_geojson); i++; }
    }

    if (boundary_geojson !== undefined) {
      if (boundary_geojson) {
        setClauses.push(`boundary = ST_SetSRID(ST_GeomFromGeoJSON($${i}::text), 4326)`);
        setClauses.push(`latitude = ST_Y(ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON($${i}::text), 4326)))`);
        setClauses.push(`longitude = ST_X(ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON($${i}::text), 4326)))`);
        values.push(boundary_geojson);
        i++;
      } else {
        setClauses.push(`boundary = NULL`);
        setClauses.push(`latitude = NULL`);
        setClauses.push(`longitude = NULL`);
      }
    }

    if (latitude !== undefined && boundary_geojson === undefined) {
      setClauses.push(`latitude = $${i}`);
      values.push(latitude);
      i++;
    }

    if (longitude !== undefined && boundary_geojson === undefined) {
      setClauses.push(`longitude = $${i}`);
      values.push(longitude);
      i++;
    }

    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    const res = await pool.query(`
      UPDATE farms
      SET ${setClauses.join(', ')}
      WHERE id = $1
      RETURNING
        id, name, area_acres, latitude, longitude, village, district, state, created_at,
        ST_AsGeoJSON(center)   AS center_geojson,
        ST_AsGeoJSON(boundary) AS boundary_geojson
    `, values);

    if (!res.rows.length) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ farm: res.rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  try {
    const res = await pool.query('DELETE FROM farms WHERE id = $1 RETURNING id', [id]);
    if (!res.rows.length) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ message: 'Farm deleted successfully' });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

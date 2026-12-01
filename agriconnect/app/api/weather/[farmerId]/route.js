// app/api/weather/[farmerId]/route.js
import { NextResponse } from 'next/server';
import pool from '../../../lib/db';

export async function GET(request, { params }) {
  const { farmerId } = await params;
  try {
    const res = await pool.query(`
      SELECT * FROM weather_snapshots
      WHERE farmer_id = $1
      ORDER BY fetched_at DESC LIMIT 1
    `, [farmerId]);

    // Use DB data if available, otherwise return mock data mimicking OpenWeatherMap
    if (!res.rows.length || !res.rows[0].current_data) {
      return NextResponse.json({
        weather: {
          fetched_at: new Date().toISOString(),
          current: {
            temp: 32,
            feels_like: 34,
            humidity: 72,
            wind_speed: 12,
            uvi: 6,
            weather: [{ main: 'Clouds', description: 'scattered clouds' }]
          },
          forecast: [
            { dt: new Date(Date.now() + 86400000).toISOString(), temp_max: 33, pop: 0.1, weather: [{ main: 'Clear' }] },
            { dt: new Date(Date.now() + 86400000 * 2).toISOString(), temp_max: 30, pop: 0.6, weather: [{ main: 'Rain' }] },
            { dt: new Date(Date.now() + 86400000 * 3).toISOString(), temp_max: 28, pop: 0.8, weather: [{ main: 'Rain' }] },
          ]
        }
      });
    }

    const row = res.rows[0];
    
    // If DB has data but it's in a different schema, map it to OWM format if necessary
    const current = row.current_data?.temp ? row.current_data : {
      temp: row.current_data?.temperature || 30,
      feels_like: row.current_data?.temperature || 32,
      humidity: row.current_data?.humidity || 60,
      wind_speed: row.current_data?.wind_speed || 10,
      uvi: 5,
      weather: [{ 
        main: row.current_data?.condition?.includes('Rain') ? 'Rain' : 'Clouds', 
        description: row.current_data?.condition || 'Cloudy' 
      }]
    };
    
    const forecast = Array.isArray(row.forecast_data) ? row.forecast_data.map((f, i) => ({
      dt: f.dt || f.date || new Date(Date.now() + 86400000 * (i+1)).toISOString(),
      temp_max: f.temp_max || f.high || 30,
      pop: f.pop || (f.rainfall_prob ? f.rainfall_prob / 100 : 0),
      weather: f.weather || [{ main: f.condition?.includes('Rain') ? 'Rain' : 'Clear' }]
    })) : [];

    return NextResponse.json({ 
      weather: {
        fetched_at: row.fetched_at,
        current,
        forecast
      } 
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

'use client';

import { useState, useEffect } from 'react';
import { withBase } from '../../lib/basePath';

export default function AlertsWeatherDashboard({ farms, cropSeasons }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!farms || farms.length === 0) return;
      
      const farm = farms[0];
      const cropSeason = cropSeasons?.find(cs => cs.farm_id === farm.id) || (cropSeasons && cropSeasons[0]);
      
      // Fallback coordinates if farm doesn't have them
      const lat = farm.latitude || 26.85;
      const lon = farm.longitude || 80.95;
      const crop = cropSeason?.crop_name || 'Paddy';

      try {
        setLoading(true);
        const res = await fetch(withBase(`/api/agro/alerts?lat=${lat}&lon=${lon}&crops=${crop}`));
        if (res.ok) {
          const result = await res.json();
          setData(result);
        }
      } catch (err) {
        console.error('Failed to fetch alerts data', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [farms, cropSeasons]);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '200px' }}>
        <div className="spinner-border text-success" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const weather = data.weather;
  const soil = data.weather?.soil;
  const alerts = data.alerts || [];
  const topAlerts = alerts.slice(0, 3);

  // Generate advisories based on weather data
  const hasRain = weather?.forecast_3day?.some(f => f.rain_3h_mm > 0 && f.dt.includes(new Date().toISOString().split('T')[0]));
  
  return (
    <div className="row align-items-stretch mt-4 animate-fade-in">
      {/* Left Column: Weather and Soil */}
      <div className="col-lg-6 col-md-12 mb-4">
        <div className="card h-100 p-4" style={{ borderRadius: '16px', border: '1px solid #E9ECEF', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
          <h5 className="fw-bold mb-4" style={{ fontSize: '1.2rem', color: '#212529' }}>Current Weather</h5>
          
          {/* Weather Params Row */}
          <div className="d-flex justify-content-between align-items-center p-3 mb-4" style={{ border: '1px solid #E2E8F0', borderRadius: '12px', background: '#F8FAFC' }}>
            <div className="d-flex align-items-center gap-2">
              <span style={{ fontSize: '1.2rem' }}>🌡️</span>
              <span className="fw-semibold">{weather?.temp_current_C}°C</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span style={{ fontSize: '1.2rem', color: '#3B82F6' }}>💧</span>
              <span className="fw-semibold">{weather?.rh_morning_pct}%</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span style={{ fontSize: '1.2rem' }}>🌧️</span>
              <span className="fw-semibold">{weather?.rainfall_3day_mm} mm</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span style={{ fontSize: '1.2rem' }}>🌬️</span>
              <span className="fw-semibold">{weather?.wind_speed_kmh} km/h</span>
            </div>
          </div>

          <h6 className="fw-bold mb-3" style={{ color: '#2E7D32' }}>Weather Based Advisories</h6>
          
          <div className="d-flex flex-column gap-3">
            {/* Advisory 1: Rain */}
            <div className="p-3" style={{ background: '#E0F2FE', border: '1px solid #BAE6FD', borderRadius: '8px', color: '#0369A1' }}>
              <div className="d-flex align-items-center gap-2">
                <i className="bi bi-cloud-rain" style={{ fontSize: '1.1rem' }}></i>
                <span className="fw-semibold">{weather?.condition}</span>
              </div>
            </div>

            {/* Advisory 2: Spray Advisory */}
            <div className="p-3" style={{ background: '#FEE2E2', border: '1px solid #FECACA', borderRadius: '8px', color: '#991B1B' }}>
              <div className="fw-bold mb-1 d-flex align-items-center gap-2">
                <span>🚜</span> Spray Advisory
              </div>
              <div style={{ fontSize: '0.9rem' }}>
                {hasRain || weather?.rain_last_1h_mm > 0 
                  ? 'Rain expected — do NOT spray.\n👉 Wait until weather clears' 
                  : 'Clear weather — optimal for spraying if required.'}
              </div>
            </div>

            {/* Advisory 3: Soil Status */}
            <div className="p-3" style={{ background: '#FEF9C3', border: '1px solid #FEF08A', borderRadius: '8px', color: '#854D0E' }}>
              <div className="d-flex align-items-center gap-2">
                <span>🌱</span>
                <span className="fw-semibold">{soil?.moisture_status || 'Optimal'}</span>
                {soil?.soil_disease_risk && <span style={{ fontSize: '0.85rem' }}>({soil.soil_disease_risk})</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Top 3 Alerts */}
      <div className="col-lg-6 col-md-12 mb-4">
        <div className="card h-100 p-4" style={{ borderRadius: '16px', border: '1px solid #E9ECEF', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
          <div className="d-flex justify-content-between align-items-center mb-4">
            <h5 className="fw-bold mb-0" style={{ fontSize: '1.2rem', color: '#212529' }}>Top {topAlerts.length} Alerts</h5>
            <span className="badge bg-danger rounded-pill px-3 py-2">{data.summary?.total_alerts || alerts.length} Total Alerts</span>
          </div>

          <div className="table-responsive flex-grow-1">
            <table className="table align-middle">
              <thead style={{ background: '#F8F9FA' }}>
                <tr>
                  <th style={{ color: '#6C757D', fontSize: '0.85rem', fontWeight: 600 }}>RANK</th>
                  <th style={{ color: '#6C757D', fontSize: '0.85rem', fontWeight: 600 }}>PROBLEM</th>
                  <th style={{ color: '#6C757D', fontSize: '0.85rem', fontWeight: 600 }}>LEVEL</th>
                </tr>
              </thead>
              <tbody>
                {topAlerts.map((alert, idx) => (
                  <tr key={idx}>
                    <td className="fw-bold" style={{ color: '#495057' }}>#{alert.rank}</td>
                    <td>
                      <div className="fw-semibold text-dark">{alert.problem_name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#6C757D' }}>{alert.scientific_name}</div>
                    </td>
                    <td>
                      <span className={`badge ${alert.weather_triggered_level.includes('RED') ? 'bg-danger' : alert.weather_triggered_level.includes('YELLOW') ? 'bg-warning text-dark' : 'bg-info'}`} style={{ fontSize: '0.75rem' }}>
                        {alert.weather_triggered_level}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div className="text-center mt-3 pt-3" style={{ borderTop: '1px solid #E9ECEF' }}>
            <a href="#" className="text-primary text-decoration-none fw-semibold d-flex align-items-center justify-content-center gap-1">
              View all alerts <i className="bi bi-arrow-right"></i>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

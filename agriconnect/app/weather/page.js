'use client';

import { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false, loading: () => <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading chart...</div> });

const WeatherMap = dynamic(
  () => import('../components/weather/WeatherMap'),
  { ssr: false, loading: () => <div style={{ height: 400, background: '#e0e0e0', borderRadius: 12 }} /> }
);

export default function WeatherForecastPage() {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [lat, setLat] = useState('28.61');
  const [lon, setLon] = useState('77.21');
  
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const setLatLon = (newLat, newLon) => {
    const formattedLat = newLat.toFixed(4);
    const formattedLon = newLon.toFixed(4);
    setLat(formattedLat);
    setLon(formattedLon);
    handleGetForecast(formattedLat, formattedLon);
  };

  const handleGetForecast = async (overrideLat = null, overrideLon = null) => {
    setLoading(true);
    setError('');
    setData(null);

    const fetchLat = overrideLat !== null ? overrideLat : lat;
    const fetchLon = overrideLon !== null ? overrideLon : lon;

    const formattedDate = date.replace(/-/g, ''); // 2026-08-07 -> 20260807

    try {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
      const res = await fetch(`${basePath}/api/weather/?lat=${fetchLat}&lon=${fetchLon}&date=${formattedDate}`);
      if (!res.ok) throw new Error('Failed to fetch weather data');
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleGetForecast();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData = useMemo(() => {
    if (!data?.mme || data.mme.error || !data.mme.rh) return [];

    const result = [];
    const { mme, rtbc } = data;

    // Based on test4_mme.php output, arrays have "NaN" at index 0. We start from 1.
    const startIdx = 1;
    const length = mme.rh.length;

    // Basic date parsing logic starting at 00:00 UTC (05:30 IST) on selected date
    const startDate = new Date(date + 'T00:00:00Z');

    for (let i = startIdx; i < length; i++) {
      const hourOffset = i * 3; // 3hr intervals
      const time = new Date(startDate.getTime() + hourOffset * 60 * 60 * 1000);
      
      const timeValue = time.toISOString();

      result.push({
        timeValue,
        rainfall: mme.apcp[i] === 'NaN' ? 0 : mme.apcp[i],
        temp: mme.temp[i] === 'NaN' ? null : mme.temp[i],
        temp_bc: rtbc?.temp_bc_realtime?.[i] === 'NaN' ? null : rtbc?.temp_bc_realtime?.[i],
        rh: mme.rh[i] === 'NaN' ? null : mme.rh[i],
        cloud: mme.tcdc?.[i] === 'NaN' ? null : mme.tcdc?.[i],
        windSpeed: mme.wspd?.[i] === 'NaN' ? null : mme.wspd?.[i],
        windDir: mme.wdir?.[i] === 'NaN' ? null : mme.wdir?.[i],
      });
    }
    return result;
  }, [data, date]);

  return (
    <>
      <div className="px-3 px-md-4 py-4 bg-light" style={{ minHeight: 'calc(100vh - 64px)' }}>
        <div className="row g-4">
          
          {/* Left Column */}
          <div className="col-12 col-lg-4 d-flex flex-column gap-3">
            <WeatherMap lat={parseFloat(lat)} lon={parseFloat(lon)} setLatLon={setLatLon} />
            
            <div className="bg-white p-4 rounded-4 shadow-sm border">
              <h3 className="h6 fw-bold mb-4">User Selection</h3>
              
              <div className="mb-3">
                <label className="d-block fw-semibold small mb-2 text-secondary">Initial Condition Date</label>
                <input type="date" className="form-control" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>

              <div className="mb-3">
                <label className="d-block fw-semibold small mb-2 text-secondary">Coordinates</label>
                <div className="d-flex gap-2 align-items-center">
                  <input type="number" step="any" placeholder="Lat" className="form-control" value={lat} onChange={(e) => setLat(e.target.value)} />
                  <input type="number" step="any" placeholder="Lon" className="form-control" value={lon} onChange={(e) => setLon(e.target.value)} />
                </div>
              </div>

              <button className="btn btn-success w-100 fw-semibold" onClick={() => handleGetForecast()} disabled={loading} style={{ backgroundColor: '#1B5E37', borderColor: '#1B5E37' }}>
                {loading ? 'Fetching...' : 'Get Forecast'}
              </button>

              {error && <div className="text-danger mt-2 small">{error}</div>}
            </div>
          </div>

          {/* Right Column */}
          <div className="col-12 col-lg-8 d-flex flex-column gap-4">
            {data && !data.mme?.error && (
              <>
                <div className="bg-white p-3 p-md-4 rounded-4 shadow-sm d-flex justify-content-between align-items-center border">
                  <div className="d-flex align-items-center gap-3">
                    <i className="bi bi-geo-alt-fill" style={{ fontSize: '3rem', color: '#1B5E37' }}></i>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1.2rem', color: '#1B5E37' }}>{data.locationName}</div>
                      <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>
                        Location: {parseFloat(lat).toFixed(2)}°N {parseFloat(lon).toFixed(2)}°E &nbsp;|&nbsp; 
                        Initial Condition: {date} 00Z
                      </div>
                    </div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-3 bg-white p-4 rounded-4 shadow-sm border">
                  <span className="fw-bold text-danger fs-5">! Warning:</span>
                  <div className="d-flex flex-grow-1 border border-2 border-dark">
                    {data.warnings.map((color, idx) => (
                      <div key={idx} className={`flex-grow-1 text-center py-2 fw-bold text-uppercase small ${idx !== data.warnings.length - 1 ? 'border-end border-2 border-dark' : ''}`} style={{ backgroundColor: color, color: color === 'green' ? '#000' : '#fff' }}>
                        Day {idx + 1}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-4 shadow-sm border">
                  <h4 className="h6 fw-bold text-secondary mb-4">Rainfall (mm)</h4>
                  <div style={{ width: '100%', height: '240px' }}>
                    <Plot
                      data={[{
                        x: chartData.map(d => d.timeValue),
                        y: chartData.map(d => d.rainfall),
                        type: 'bar',
                        marker: {color: '#0000FF'},
                        name: 'Rainfall (mm)'
                      }]}
                      layout={{
                        margin: { t: 10, b: 40, l: 40, r: 20 },
                        autosize: true,
                        xaxis: { type: 'date', tickformat: '%d/%m<br>%I %p', tickangle: 0, tickfont: { size: 10 } }
                      }}
                      useResizeHandler={true}
                      style={{width: '100%', height: '100%'}}
                      config={{ displayModeBar: false }}
                    />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-4 shadow-sm border">
                  <h4 className="h6 fw-bold text-secondary mb-4">Temperature (°C)</h4>
                  <div style={{ width: '100%', height: '240px' }}>
                    <Plot
                      data={[
                        {
                          x: chartData.map(d => d.timeValue),
                          y: chartData.map(d => d.temp),
                          type: 'scatter',
                          mode: 'lines+markers',
                          marker: {color: '#FF0000'},
                          name: 'Forecast'
                        },
                        {
                          x: chartData.map(d => d.timeValue),
                          y: chartData.map(d => d.temp_bc),
                          type: 'scatter',
                          mode: 'lines+markers',
                          marker: {color: '#8B0000'},
                          name: 'Bias-corrected'
                        }
                      ]}
                      layout={{
                        margin: { t: 10, b: 40, l: 40, r: 20 },
                        autosize: true,
                        xaxis: { type: 'date', tickformat: '%d/%m<br>%I %p', tickangle: 0, tickfont: { size: 10 } },
                        legend: { orientation: 'h', y: -0.2 }
                      }}
                      useResizeHandler={true}
                      style={{width: '100%', height: '100%'}}
                      config={{ displayModeBar: false }}
                    />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-4 shadow-sm border">
                  <h4 className="h6 fw-bold text-secondary mb-4">Relative Humidity (%)</h4>
                  <div style={{ width: '100%', height: '240px' }}>
                    <Plot
                      data={[{
                        x: chartData.map(d => d.timeValue),
                        y: chartData.map(d => d.rh),
                        type: 'scatter',
                        mode: 'lines+markers',
                        marker: {color: '#008000'},
                        name: 'Relative Humidity'
                      }]}
                      layout={{
                        margin: { t: 10, b: 40, l: 40, r: 20 },
                        autosize: true,
                        yaxis: { range: [0, 100] },
                        xaxis: { type: 'date', tickformat: '%d/%m<br>%I %p', tickangle: 0, tickfont: { size: 10 } }
                      }}
                      useResizeHandler={true}
                      style={{width: '100%', height: '100%'}}
                      config={{ displayModeBar: false }}
                    />
                  </div>
                </div>
                <div className="bg-white p-4 rounded-4 shadow-sm border">
                  <h4 className="h6 fw-bold text-secondary mb-4">Cloud Cover (%)</h4>
                  <div style={{ width: '100%', height: '240px' }}>
                    <Plot
                      data={[{
                        x: chartData.map(d => d.timeValue),
                        y: chartData.map(d => d.cloud),
                        type: 'scatter',
                        mode: 'lines+markers',
                        marker: {color: '#800080'},
                        name: 'Cloud Cover (%)'
                      }]}
                      layout={{
                        margin: { t: 10, b: 40, l: 40, r: 20 },
                        autosize: true,
                        yaxis: { range: [0, 100] },
                        xaxis: { type: 'date', tickformat: '%d/%m<br>%I %p', tickangle: 0, tickfont: { size: 10 } }
                      }}
                      useResizeHandler={true}
                      style={{width: '100%', height: '100%'}}
                      config={{ displayModeBar: false }}
                    />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-4 shadow-sm border">
                  <h4 className="h6 fw-bold text-secondary mb-4">Wind Speed (m/s) and Wind Direction</h4>
                  <div style={{ width: '100%', height: '240px' }}>
                    <Plot
                      data={[
                        {
                          x: chartData.map(d => d.timeValue),
                          y: chartData.map(d => d.windSpeed),
                          type: 'scatter',
                          mode: 'lines+markers',
                          marker: {color: '#66B2FF', size: 6},
                          line: {color: '#66B2FF', width: 2},
                          name: 'Wind Speed (m/s)',
                          yaxis: 'y'
                        },
                        {
                          x: chartData.map(d => d.timeValue),
                          y: chartData.map(() => 0),
                          type: 'scatter',
                          mode: 'markers',
                          marker: {
                            symbol: 'arrow',
                            size: 14,
                            color: '#000000',
                            angle: chartData.map(d => -(d.windDir || 0))
                          },
                          name: 'Wind Direction',
                          hovertext: chartData.map(d => `Dir: ${d.windDir}°`),
                          hoverinfo: 'text',
                          yaxis: 'y2'
                        }
                      ]}
                      layout={{
                        margin: { t: 10, b: 40, l: 40, r: 20 },
                        autosize: true,
                        yaxis: { domain: [0.25, 1], title: 'Speed (m/s)' },
                        yaxis2: { domain: [0, 0.15], showgrid: false, zeroline: false, showticklabels: false, range: [-1, 1] },
                        xaxis: { type: 'date', tickformat: '%d/%m<br>%I %p', tickangle: 0, tickfont: { size: 10 } },
                        showlegend: false
                      }}
                      useResizeHandler={true}
                      style={{width: '100%', height: '100%'}}
                      config={{ displayModeBar: false }}
                    />
                  </div>
                </div>
              </>
            )}

            {data?.mme?.error && (
              <div style={{ textAlign: 'center', padding: '60px', color: '#b91c1c', border: '2px dashed #fca5a5', borderRadius: '12px', background: '#fef2f2' }}>
                <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: '3rem', marginBottom: '16px', display: 'block', color: '#ef4444' }}></i>
                <strong>No forecast data found for this location and date.</strong><br/>
                Please try another location or a more recent date. (API returned: {data.mme.error})
              </div>
            )}
            
            {!data && !loading && (
              <div style={{ textAlign: 'center', padding: '60px', color: '#64748b', border: '2px dashed #cbd5e1', borderRadius: '12px' }}>
                <i className="bi bi-cloud-sun" style={{ fontSize: '3rem', marginBottom: '16px', display: 'block' }}></i>
                Select a location on the map and click "Get Forecast" to view weather details.
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

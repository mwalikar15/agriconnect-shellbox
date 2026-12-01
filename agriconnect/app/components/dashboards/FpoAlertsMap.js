'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { withBase } from '../../lib/basePath';

function loadCSS(href) {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') { reject(); return; }
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

export default function FpoAlertsMap({ farmers }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let destroyed = false;

    async function initMap() {
      try {
        loadCSS('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
        await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');

        // Wait for Leaflet to fully load
        while (!window.L) {
          await new Promise(r => setTimeout(r, 100));
        }

        if (destroyed || !mapContainerRef.current) return;

        const L = window.L;
        const map = L.map(mapContainerRef.current).setView([20.5937, 78.9629], 5);
        mapInstanceRef.current = map;

        L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; Carto'
        }).addTo(map);

        if (destroyed) return;

        const DISTRICT_COORDS = {
            'Lucknow': { lat: 26.8467, lon: 80.9462 },
            'Varanasi': { lat: 25.3176, lon: 82.9739 },
            'Gorakhpur': { lat: 26.7606, lon: 83.3732 },
            'Prayagraj': { lat: 25.4358, lon: 81.8463 },
            'Agra': { lat: 27.1767, lon: 78.0081 },
            'Meerut': { lat: 28.9845, lon: 77.7064 },
            'Saharanpur': { lat: 29.9640, lon: 77.5460 },
        };

        // Fetch farms and crop details for all farmers using Promise.all
        const detailsPromises = farmers.map(async farmer => {
            try {
                let lat = farmer.latitude ? parseFloat(farmer.latitude) : null;
                let lon = farmer.longitude ? parseFloat(farmer.longitude) : null;
                let boundary = null;

                // Get farm coordinates
                const farmsRes = await api.getFarms(farmer.id).catch(() => ({ farms: [] }));
                // Get farmer crop details
                const farmerDetailsRes = await api.getFarmer(farmer.id).catch(() => ({ crop_seasons: [] }));

                if (farmsRes?.farms && farmsRes.farms.length > 0) {
                    for (const farm of farmsRes.farms) {
                        let fLat = farm.latitude ? parseFloat(farm.latitude) : null;
                        let fLon = farm.longitude ? parseFloat(farm.longitude) : null;
                        let fBoundary = null;

                        if (farm.boundary_geojson) {
                            try { fBoundary = JSON.parse(farm.boundary_geojson); } catch(e){}
                        } else if (farm.center_geojson) {
                            try {
                                const center = JSON.parse(farm.center_geojson);
                                if (center?.coordinates) {
                                    fLon = center.coordinates[0];
                                    fLat = center.coordinates[1];
                                }
                            } catch(e){}
                        }

                        if ((!fLat || !fLon) && fBoundary) {
                            if (fBoundary.type === 'Polygon' && fBoundary.coordinates?.[0]?.length) {
                                const coords = fBoundary.coordinates[0];
                                fLat = coords.reduce((s, c) => s + c[1], 0) / coords.length;
                                fLon = coords.reduce((s, c) => s + c[0], 0) / coords.length;
                            } else if (fBoundary.type === 'MultiPolygon' && fBoundary.coordinates?.[0]?.[0]?.length) {
                                const coords = fBoundary.coordinates[0][0];
                                fLat = coords.reduce((s, c) => s + c[1], 0) / coords.length;
                                fLon = coords.reduce((s, c) => s + c[0], 0) / coords.length;
                            }
                        }

                        if (fLat && fLon) {
                            lat = fLat;
                            lon = fLon;
                            boundary = fBoundary;
                            break;
                        }
                    }
                }

                if ((!lat || !lon) && farmer.district && DISTRICT_COORDS[farmer.district]) {
                    lat = DISTRICT_COORDS[farmer.district].lat;
                    lon = DISTRICT_COORDS[farmer.district].lon;
                }

                if (lat && lon) {
                    const cropSeason = farmerDetailsRes?.crop_seasons?.[0];
                    const cropName = cropSeason?.crop_name || 'Paddy';
                    return {
                        id: farmer.id,
                        name: farmer.name,
                        lat,
                        lon,
                        boundary,
                        cropName
                    };
                }
            } catch(e) {
                console.error("Failed to fetch details for farmer", farmer.id, e);
            }
            return null;
        });

        const detailsResults = await Promise.all(detailsPromises);
        const farmersPayload = detailsResults.filter(r => r !== null);

        if (destroyed) return;

        // Fetch alerts for all farmers in parallel
        const alertsPromises = farmersPayload.map(async (farmerData) => {
            try {
                const res = await fetch(withBase(`/api/agro/alerts?lat=${farmerData.lat}&lon=${farmerData.lon}&crops=${farmerData.cropName}`));
                if (res.ok) {
                    const data = await res.json();
                    return {
                        id: farmerData.id,
                        alerts: data.alerts || [],
                        total_alerts: data.summary?.total_alerts || (data.alerts?.length || 0)
                    };
                }
            } catch (e) {
                console.error("Failed to fetch alerts for farmer", farmerData.id, e);
            }
            return {
                id: farmerData.id,
                alerts: [],
                total_alerts: 0
            };
        });

        const alertsResults = await Promise.all(alertsPromises);
        if (destroyed) return;

        const alertsMap = {};
        alertsResults.forEach(r => {
            alertsMap[r.id] = {
                alerts: r.alerts,
                total_alerts: r.total_alerts
            };
        });

        const bounds = L.latLngBounds();
        let hasBounds = false;

        for (const farmerData of farmersPayload) {
            const alertInfo = alertsMap[farmerData.id] || { alerts: [], total_alerts: 0 };
            const count = alertInfo.total_alerts;
            
            // Determine color based on alert severity
            let markerColor = '#198754'; // Green (Healthy / 0 alerts)
            let textColor = 'white';
            
            const hasRedAlert = alertInfo.alerts.some(a => a.weather_triggered_level?.includes('RED') || a.original_alert_level?.includes('RED'));
            const hasYellowAlert = alertInfo.alerts.some(a => a.weather_triggered_level?.includes('YELLOW') || a.original_alert_level?.includes('YELLOW'));

            if (count > 0) {
                if (hasRedAlert) {
                    markerColor = '#dc3545'; // Red
                } else if (hasYellowAlert) {
                    markerColor = '#ffc107'; // Yellow
                    textColor = '#333';
                } else {
                    markerColor = '#0dcaf0'; // Info / Blue
                }
            }

            if (farmerData.boundary) {
                const geoJsonLayer = L.geoJSON(farmerData.boundary, {
                    style: { color: markerColor, weight: 2, fillColor: markerColor, fillOpacity: 0.2 }
                }).addTo(map);
                bounds.extend(geoJsonLayer.getBounds());
                hasBounds = true;
            } else {
                bounds.extend([farmerData.lat, farmerData.lon]);
                hasBounds = true;
            }

            const customIcon = L.divIcon({
                className: 'custom-alert-marker',
                html: `<div style="
                    background-color: ${markerColor};
                    color: ${textColor};
                    border: 2px solid white;
                    border-radius: 50%;
                    width: 30px;
                    height: 30px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-weight: bold;
                    font-size: 13px;
                    box-shadow: 0 2px 5px rgba(0,0,0,0.3);
                ">${count}</div>`,
                iconSize: [30, 30],
                iconAnchor: [15, 15],
                popupAnchor: [0, -15]
            });

            // Build detailed popup HTML
            let alertsHtml = '';
            if (alertInfo.alerts.length > 0) {
                // Only show top 3 alerts
                const topAlerts = alertInfo.alerts.slice(0, 3);
                alertsHtml = topAlerts.map(a => {
                    const level = a.weather_triggered_level || a.original_alert_level || 'Alert';
                    const badgeColor = level.includes('RED') ? '#dc3545' : level.includes('YELLOW') ? '#ffc107' : '#0dcaf0';
                    const badgeTextColor = level.includes('YELLOW') ? '#333' : 'white';
                    
                    return `
                        <div style="margin-bottom: 8px; font-size: 0.82rem; text-align: left; border-bottom: 1px solid #f1f3f5; padding-bottom: 6px;">
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px;">
                                <strong style="color: #212529;">${a.problem_name}</strong>
                                <span style="background-color: ${badgeColor}; color: ${badgeTextColor}; font-size: 0.65rem; padding: 2px 6px; border-radius: 4px; font-weight: bold; white-space: nowrap;">${level}</span>
                            </div>
                            <div style="font-size: 0.75rem; color: #6c757d;">Type: ${a.problem_type || 'N/A'}</div>
                        </div>
                    `;
                }).join('');
            } else {
                alertsHtml = '<div style="color: #198754; font-weight: 600; font-size: 0.85rem; text-align: center; padding: 10px 0;">No active alerts for this farm.</div>';
            }

            const popupContent = `
                <div style="width: 260px; padding: 5px; font-family: system-ui, -apple-system, sans-serif;">
                    <strong style="font-size: 1.05rem; display: block; margin-bottom: 2px; color: #212529;">${farmerData.name}</strong>
                    <span style="font-size: 0.8rem; color: #495057; display: block;">Crop: <strong>${farmerData.cropName}</strong></span>
                    <span style="font-size: 0.78rem; color: #6c757d; display: block; margin-bottom: 8px;">Location: ${farmerData.lat.toFixed(4)}, ${farmerData.lon.toFixed(4)}</span>
                    <hr style="margin: 8px 0; border: none; border-top: 1px solid #dee2e6;" />
                    <div style="max-height: 180px; overflow-y: auto; padding-right: 4px;">
                        ${alertsHtml}
                    </div>
                </div>
            `;

            const marker = L.marker([farmerData.lat, farmerData.lon], { icon: customIcon }).addTo(map);
            marker.bindPopup(popupContent);
        }

        if (hasBounds) {
            map.fitBounds(bounds, { padding: [40, 40] });
        }
        
        setLoading(false);
      } catch (err) {
        console.error('Alerts Map init failed:', err);
        setLoading(false);
      }
    }
    
    if (farmers && farmers.length > 0) {
        initMap();
    } else {
        setLoading(false);
    }

    return () => {
      destroyed = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [farmers]);

  return (
    <div className="card shadow-sm h-100" style={{ borderRadius: '16px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'relative', flex: 1, minHeight: '500px', width: '100%' }}>
        {loading && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 10,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(255,255,255,0.8)'
          }}>
            <div className="spinner-border text-success" />
          </div>
        )}
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
      </div>
      <div className="card-footer bg-white py-3">
         <div className="d-flex flex-wrap gap-4 justify-content-center" style={{ fontSize: '0.85rem', color: '#495057' }}>
            <div className="d-flex align-items-center">
              <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#dc3545', marginRight: 6, display: 'inline-block' }}></span> 
              Red Alert
            </div>
            <div className="d-flex align-items-center">
              <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#ffc107', marginRight: 6, display: 'inline-block' }}></span> 
              Yellow Watch
            </div>
            <div className="d-flex align-items-center">
              <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#198754', marginRight: 6, display: 'inline-block' }}></span> 
              No Alerts
            </div>
         </div>
      </div>
    </div>
  );
}

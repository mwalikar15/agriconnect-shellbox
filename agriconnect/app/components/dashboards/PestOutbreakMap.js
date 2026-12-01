'use client';

import { useEffect, useRef, useCallback } from 'react';

// ─── CDN loaders ──────────────────────────────────────────────────────────────
function loadCSS(href) {
  if (typeof document === 'undefined' || document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href;
  document.head.appendChild(l);
}
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') return reject();
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

// ─── Risk helpers ─────────────────────────────────────────────────────────────
const alertLevel = a =>
  (a.weather_triggered_level || a.original_alert_level || '').toUpperCase();

function getRisk(alerts = []) {
  if (!alerts?.length) return 'none';
  if (alerts.some(a => alertLevel(a).includes('RED')))    return 'red';
  if (alerts.some(a => alertLevel(a).includes('YELLOW'))) return 'yellow';
  return 'advisory';
}

const RISK_STYLE = {
  red:      { bg:'#EF4444', border:'#B91C1C', text:'#fff',    label:'HIGH RISK'  },
  yellow:   { bg:'#F59E0B', border:'#B45309', text:'#1a1a1a', label:'WATCH'      },
  advisory: { bg:'#3B82F6', border:'#1D4ED8', text:'#fff',    label:'ADVISORY'   },
  none:     { bg:'#22C55E', border:'#15803D', text:'#fff',    label:'ALL CLEAR'  },
};

// ─── Marker HTML ──────────────────────────────────────────────────────────────
function markerSVG(risk, alertCount, isBlock) {
  const s = RISK_STYLE[risk] || RISK_STYLE.none;
  const w = isBlock ? 44 : 56, h = isBlock ? 44 : 56, r = isBlock ? 22 : 10;
  if (isBlock) {
    // Circle for blocks
    return `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
        <div style="width:${w}px;height:${h}px;border-radius:50%;
          background:${s.bg};border:2.5px solid ${s.border};color:${s.text};
          display:flex;flex-direction:column;align-items:center;justify-content:center;
          font-family:Inter,system-ui,sans-serif;font-weight:800;
          box-shadow:0 3px 10px rgba(0,0,0,0.22);line-height:1;">
          <span style="font-size:14px;">${alertCount}</span>
          <span style="font-size:7px;opacity:0.85;">${s.label.split(' ')[0]}</span>
        </div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid ${s.border};margin-top:-1px;"></div>
      </div>`;
  }
  // Rounded rectangle for districts
  return `
    <div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
      <div style="width:${w}px;height:${h}px;border-radius:${r}px;
        background:${s.bg};border:2.5px solid ${s.border};color:${s.text};
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        font-family:Inter,system-ui,sans-serif;font-weight:800;
        box-shadow:0 4px 12px rgba(0,0,0,0.25);line-height:1.1;">
        <span style="font-size:16px;">${alertCount}</span>
        <span style="font-size:7px;opacity:0.85;letter-spacing:0.04em;">${s.label}</span>
      </div>
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${s.border};margin-top:-1px;"></div>
    </div>`;
}

// ─── Popup HTML ───────────────────────────────────────────────────────────────
function buildPopup(name, alerts, weather, level) {
  const risk = getRisk(alerts);
  const rs = RISK_STYLE[risk];
  const loc = level === 'state' ? 'District · Uttar Pradesh' : level === 'district' ? 'Block · Uttar Pradesh' : 'Uttar Pradesh';

  const weatherRow = weather ? `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
      <div style="background:#f0fdf4;border-radius:7px;padding:6px 8px;font-size:11px;">
        <div style="color:#64748b;font-size:9px;">TEMP</div>
        <div style="font-weight:700;color:#1e293b;">${weather.temp_current_C ?? '--'}°C</div>
      </div>
      <div style="background:#eff6ff;border-radius:7px;padding:6px 8px;font-size:11px;">
        <div style="color:#64748b;font-size:9px;">HUMIDITY</div>
        <div style="font-weight:700;color:#1e293b;">${weather.rh_morning_pct ?? '--'}%</div>
      </div>
      <div style="background:#f0f9ff;border-radius:7px;padding:6px 8px;font-size:11px;">
        <div style="color:#64748b;font-size:9px;">RAINFALL 3D</div>
        <div style="font-weight:700;color:#1e293b;">${weather.rainfall_3day_mm ?? '--'} mm</div>
      </div>
      <div style="background:#fdf4ff;border-radius:7px;padding:6px 8px;font-size:11px;">
        <div style="color:#64748b;font-size:9px;">WIND</div>
        <div style="font-weight:700;color:#1e293b;">${weather.wind_speed_kmh ?? '--'} km/h</div>
      </div>
    </div>` : '';

  const alertRows = !alerts?.length
    ? `<div style="color:#22c55e;text-align:center;padding:10px;font-size:12px;font-weight:600;">✓ No active alerts</div>`
    : alerts.slice(0, 5).map(a => {
        const lv = alertLevel(a);
        const bc = lv.includes('RED') ? '#EF4444' : lv.includes('YELLOW') ? '#F59E0B' : '#3B82F6';
        const bt = lv.includes('YELLOW') ? '#1a1a1a' : '#fff';
        const cropLabel = a.crop || a.crop_name || '';
        return `
          <div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid #f1f5f9;align-items:flex-start;">
            <span style="background:${bc};color:${bt};border-radius:4px;padding:2px 5px;font-size:8px;font-weight:700;white-space:nowrap;flex-shrink:0;margin-top:2px;">${lv||'ALERT'}</span>
            <div style="min-width:0;">
              <div style="font-size:12px;font-weight:600;color:#1e293b;">${a.problem_name || '—'}</div>
              <div style="font-size:10px;color:#64748b;">${a.problem_type||''}${cropLabel?' · '+cropLabel:''}</div>
            </div>
          </div>`;
      }).join('');

  return `
    <div style="width:280px;font-family:Inter,system-ui,sans-serif;padding:2px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div>
          <div style="font-size:14px;font-weight:800;color:#0f172a;">${name}</div>
          <div style="font-size:10px;color:#64748b;">${loc}</div>
        </div>
        <span style="background:${rs.bg};color:${rs.text};border:1.5px solid ${rs.border};
          border-radius:20px;padding:3px 10px;font-size:9px;font-weight:700;">${rs.label}</span>
      </div>
      ${weatherRow}
      <div style="font-size:9px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px;">
        Alerts (${alerts?.length ?? 0})
      </div>
      <div style="max-height:180px;overflow-y:auto;">${alertRows}</div>
      <div style="margin-top:8px;font-size:10px;color:#94a3b8;text-align:center;">
        Click to ${level === 'state' ? 'drill into district' : 'view block details'}
      </div>
    </div>`;
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function PestOutbreakMap({
  points = [],
  alertsMap = {},
  weatherMap = {},
  selectedName,
  onSelect,
  filters = {},
  drillLevel = 'state',
  biharBounds,
}) {
  const containerRef = useRef(null);
  const mapRef       = useRef(null);
  const markerLayer  = useRef(null);
  const readyRef     = useRef(false);

  // ── Init Leaflet once ──────────────────────────────────────────────────────
  useEffect(() => {
    let destroyed = false;
    async function init() {
      try {
        loadCSS('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
        await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
        while (!window.L) await new Promise(r => setTimeout(r, 80));
        if (destroyed || !containerRef.current) return;

        if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }

        const L = window.L;
        const [clat, clon] = biharBounds?.center ?? [26.8467, 80.9462];
        const zoom         = biharBounds?.zoom   ?? 7;

        const map = L.map(containerRef.current, {
          center: [clat, clon], zoom,
          zoomControl: true,
        });
        mapRef.current = map;

        // Base tile — clean light Carto
        L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
          attribution:'© OpenStreetMap © CartoDB',
          subdomains:'abcd', maxZoom:19,
        }).addTo(map);

        // State boundary hint
        if (biharBounds?.bounds) {
          L.rectangle(biharBounds.bounds, {
            color:'#1B5E37', weight:2, dashArray:'6 4',
            fill:false, interactive:false, opacity:0.6,
          }).addTo(map);
          // Shade outside
          const world = [[-90,-180],[-90,180],[90,180],[90,-180]];
          const [[s,w],[n,e]] = biharBounds.bounds;
          L.polygon([world,[[s,w],[s,e],[n,e],[n,w]]], {
            color:'none', fillColor:'#0F3D21', fillOpacity:0.06, interactive:false,
          }).addTo(map);
        }

        // "Uttar Pradesh" label
        const labelIcon = L.divIcon({
          className:'',
          html:`<div style="background:rgba(27,94,55,0.82);color:#fff;border-radius:20px;
            padding:3px 10px;font-size:11px;font-weight:700;font-family:Inter,sans-serif;
            border:1.5px solid rgba(255,255,255,0.35);white-space:nowrap;
            box-shadow:0 2px 8px rgba(0,0,0,0.18);">Uttar Pradesh, India</div>`,
          iconSize:[120,24], iconAnchor:[60,12],
        });
        L.marker([26.8467, 80.9462], { icon:labelIcon, interactive:false, zIndexOffset:-1000 }).addTo(map);

        markerLayer.current = L.layerGroup().addTo(map);
        readyRef.current = true;

        // Trigger initial marker draw
        drawMarkers();
      } catch (err) {
        console.error('Leaflet init failed:', err);
      }
    }
    init();
    return () => {
      destroyed = true;
      readyRef.current = false;
      mapRef.current?.remove();
      mapRef.current = null;
      markerLayer.current = null;
    };
  }, []); // eslint-disable-line

  // ── Re-zoom Bihar when returning to state view ────────────────────────────
  useEffect(() => {
    if (!readyRef.current || !mapRef.current || !biharBounds) return;
    if (drillLevel === 'state') {
      mapRef.current.flyTo(biharBounds.center, biharBounds.zoom, { duration:1 });
    }
  }, [drillLevel]); // eslint-disable-line

  // ── Draw markers whenever data or filters change ──────────────────────────
  const drawMarkers = useCallback(() => {
    if (!readyRef.current || !markerLayer.current || !window.L) return;
    const L     = window.L;
    const layer = markerLayer.current;
    layer.clearLayers();
    const isBlock = drillLevel !== 'state';

    points.forEach(pt => {
      const name = pt.name ?? pt.district;
      const lat  = parseFloat(pt.latitude ?? pt.lat);
      const lon  = parseFloat(pt.longitude ?? pt.lon);
      if (!name || isNaN(lat) || isNaN(lon)) return;

      let alerts = alertsMap[name] ?? pt.alerts ?? [];

      // Apply filters
      if (filters.alertType) {
        alerts = alerts.filter(a =>
          (a.problem_type || '').toLowerCase().includes(filters.alertType.toLowerCase()));
      }
      if (filters.crop) {
        alerts = alerts.filter(a =>
          (a.crop || a.crop_name || '').toLowerCase().includes(filters.crop.toLowerCase()));
      }

      const risk  = getRisk(alerts);
      const isSelected = selectedName === name;

      const icon = L.divIcon({
        className:'',
        html: markerSVG(risk, alerts.length, isBlock),
        iconSize:    isBlock ? [44, 51] : [56, 64],
        iconAnchor:  isBlock ? [22, 51] : [28, 64],
        popupAnchor: [0, isBlock ? -53 : -66],
      });

      const marker = L.marker([lat, lon], {
        icon,
        zIndexOffset: isSelected ? 1000 : 0,
      }).addTo(layer);

      if (isSelected) {
        const el = marker.getElement?.();
        if (el) el.style.filter = 'drop-shadow(0 0 10px rgba(99,102,241,0.85))';
      }

      const weather = weatherMap[name] ?? pt.weather ?? null;
      marker.bindPopup(
        buildPopup(name, alerts, weather, drillLevel),
        { maxWidth:310, className:'agri-popup' }
      );

      marker.on('click', () => {
        if (isBlock) {
          mapRef.current?.flyTo([lat, lon], 11, { duration:0.8 });
        } else {
          mapRef.current?.flyTo([lat, lon], 9,  { duration:1   });
        }
        onSelect?.(name);
      });
    });
  }, [points, alertsMap, weatherMap, selectedName, filters, drillLevel, onSelect]);

  useEffect(() => {
    drawMarkers();
  }, [drawMarkers]);

  return (
    <div style={{ position:'relative', width:'100%', height:'100%', borderRadius:14, overflow:'hidden' }}>
      {/* Map level badge */}
      <div style={{
        position:'absolute', top:10, left:10, zIndex:1000,
        background:'rgba(255,255,255,0.95)',
        border:'1px solid rgba(0,0,0,0.07)',
        borderRadius:9, padding:'6px 11px',
        backdropFilter:'blur(8px)',
        boxShadow:'0 2px 8px rgba(0,0,0,0.1)',
        fontSize:'11px', fontFamily:'Inter,sans-serif',
        display:'flex', alignItems:'center', gap:6,
      }}>
        <span style={{ fontSize:'13px' }}>
          {drillLevel==='state' ? '🗺️' : drillLevel==='district' ? '📍' : '🏘️'}
        </span>
        <div>
          <div style={{ fontWeight:700, color:'#1B5E37', fontSize:'9px', textTransform:'uppercase', letterSpacing:'0.06em' }}>
            {drillLevel==='state' ? 'All Bihar Districts' : drillLevel==='district' ? 'Block View' : 'Village View'}
          </div>
          <div style={{ color:'#64748b', fontSize:'9px', marginTop:1 }}>Click a marker to drill down</div>
        </div>
      </div>

      {/* Legend */}
      <div style={{
        position:'absolute', bottom:20, left:10, zIndex:1000,
        background:'rgba(255,255,255,0.96)',
        border:'1px solid rgba(0,0,0,0.07)',
        borderRadius:10, padding:'10px 12px',
        backdropFilter:'blur(8px)',
        boxShadow:'0 3px 12px rgba(0,0,0,0.1)',
        fontSize:'11px', fontFamily:'Inter,sans-serif',
      }}>
        <div style={{ fontWeight:700, marginBottom:6, color:'#374151', fontSize:'9px', textTransform:'uppercase', letterSpacing:'0.06em' }}>
          Risk Level
        </div>
        {Object.entries(RISK_STYLE).map(([key, s]) => (
          <div key={key} style={{ display:'flex', alignItems:'center', gap:6, marginBottom:4 }}>
            <span style={{
              width:10, height:10, borderRadius:'50%',
              background:s.bg, border:`1.5px solid ${s.border}`,
              display:'inline-block', flexShrink:0,
            }} />
            <span style={{ color:'#4b5563', fontWeight:500 }}>{s.label}</span>
          </div>
        ))}
      </div>

      <div ref={containerRef} style={{ width:'100%', height:'100%' }} />

      <style>{`
        .agri-popup .leaflet-popup-content-wrapper {
          border-radius: 14px !important;
          box-shadow: 0 8px 30px rgba(0,0,0,0.16) !important;
          padding: 0 !important;
          overflow: hidden;
        }
        .agri-popup .leaflet-popup-content { margin: 12px !important; }
        .agri-popup .leaflet-popup-tip-container { display:none; }
      `}</style>
    </div>
  );
}

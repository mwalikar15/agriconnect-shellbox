'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { withBase } from '../lib/basePath';

const PestMap     = dynamic(() => import('../components/dashboards/PestOutbreakMap'),  { ssr: false });
const Sidebar     = dynamic(() => import('../components/dashboards/OutbreakSidebar'),  { ssr: false });
const DetailPanel = dynamic(() => import('../components/dashboards/AlertDetailPanel'), { ssr: false });

// ─── ONLY ONE EXTERNAL API used: /alerts ──────────────────────────────────────
// Proxied through Next.js to avoid CORS — see app/api/agro/alerts/route.js
const ALERTS_API = withBase('/api/agro/alerts');

// ─── UP crops ─────────────────────────────────────────────────────────────────
const UP_CROPS = [
  'Paddy', 'Wheat', 'Maize', 'Mustard', 'Sugarcane', 'Mango (Dasheri)',
  'Potato', 'Onion', 'Tomato', 'Pigeon Pea (Arhar)',
  'Lentil (Masur)', 'Soybean', 'Groundnut', 'Banana',
  'Chilli', 'Brinjal', 'Chickpea', 'Green Gram (Moong)', 'Turmeric',
];
const BIHAR_CROPS = UP_CROPS;

// ─── UP map bounds ────────────────────────────────────────────────────────────
export const UP_BOUNDS = {
  center: [26.8467, 80.9462], zoom: 7,
  bounds: [[23.87, 77.08], [30.41, 84.63]],
};
export const BIHAR_BOUNDS = UP_BOUNDS;

// ─── Alert level helper ───────────────────────────────────────────────────────
const alertLevel = a =>
  (a.weather_triggered_level || a.original_alert_level || '').toUpperCase();

// ─── Breadcrumb ───────────────────────────────────────────────────────────────
function Breadcrumb({ level, district, block, onNavigate }) {
  const crumbs = [
    { key: 'state',    label: 'Uttar Pradesh'    },
    ...(level !== 'state'           ? [{ key: 'district', label: district }] : []),
    ...(level === 'block' && block  ? [{ key: 'block',    label: block    }] : []),
  ];
  return (
    <nav style={{ display:'flex', alignItems:'center', gap:3 }}>
      {crumbs.map((c, i) => (
        <span key={c.key} style={{ display:'flex', alignItems:'center', gap:3 }}>
          {i > 0 && <i className="bi bi-chevron-right" style={{ fontSize:'0.6rem', color:'#94A3B8' }} />}
          <button
            onClick={() => i < crumbs.length - 1 && onNavigate(c.key)}
            style={{
              background:'none', border:'none', padding:'1px 4px', borderRadius:4,
              fontSize:'0.75rem', fontWeight: i === crumbs.length - 1 ? 700 : 500,
              color: i === crumbs.length - 1 ? '#1B5E37' : '#64748B',
              cursor: i < crumbs.length - 1 ? 'pointer' : 'default',
            }}
          >
            {i === 0 && '📍 '}
            {c.label}
          </button>
        </span>
      ))}
    </nav>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export default function BiharOutbreakDashboard() {

  // ── Geo data from local JSON ──────────────────────────────────────────────
  const [biharGeo,  setBiharGeo]  = useState([]);   // raw JSON [{district, district_center, blocks[]}]
  const [districts, setDistricts] = useState([]);   // flat district list for state-level map

  // ── Alerts/weather keyed by name (district or block) ─────────────────────
  const [alertsMap,  setAlertsMap]  = useState({});
  const [weatherMap, setWeatherMap] = useState({});
  const [geoMap,     setGeoMap]     = useState({});

  // ── Block-level data ─────────────────────────────────────────────────────
  const [blockPoints,     setBlockPoints]     = useState([]);
  const [blockAlertsMap,  setBlockAlertsMap]  = useState({});
  const [blockWeatherMap, setBlockWeatherMap] = useState({});

  // ── Drill state ───────────────────────────────────────────────────────────
  const [drillLevel,       setDrillLevel]       = useState('state');
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [selectedBlock,    setSelectedBlock]    = useState(null);

  // ── Right panel ───────────────────────────────────────────────────────────
  const [panelData, setPanelData] = useState(null);

  // ── Filters ───────────────────────────────────────────────────────────────
  const [filters, setFilters] = useState({ alertType: '', crop: '' });

  // ── Loading ───────────────────────────────────────────────────────────────
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [loadingBlocks, setLoadingBlocks] = useState(false);

  const abortRef      = useRef(null);
  const blockAbortRef = useRef(null);

  // ─── 1. Load geo data from local JSON ─────────────────────────────────────
  //        — No /districts or /crops API calls —
  useEffect(() => {
    fetch(withBase('/uttar-pradesh-district-blocks.json'))
      .then(r => r.json())
      .then(data => {
        setBiharGeo(data);
        // Flatten to district-level points for the state map
        const districtList = data.map(d => ({
          name:      d.district,
          district:  d.district,
          state:     'Uttar Pradesh',
          latitude:  d.district_center.latitude,
          longitude: d.district_center.longitude,
          blockCount: d.blocks.length,
        }));
        setDistricts(districtList);
      })
      .catch(err => console.error('Failed to load uttar-pradesh-district-blocks.json:', err));
  }, []);

  // ─── 2. Fetch alerts for all 38 Bihar districts ────────────────────────────
  const fetchDistrictAlerts = useCallback(async (districtList) => {
    if (!districtList?.length) return;
    setLoadingAlerts(true);
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    const { signal } = abortRef.current;

    const BATCH = 5;
    try {
      for (let i = 0; i < districtList.length; i += BATCH) {
        if (signal.aborted) break;
        const batch = districtList.slice(i, i + BATCH);
        const na = {}, nw = {}, ng = {};

        await Promise.allSettled(batch.map(async d => {
          const lat  = parseFloat(d.latitude);
          const lon  = parseFloat(d.longitude);
          const name = d.name || d.district;
          if (!name || isNaN(lat) || isNaN(lon)) return;
          try {
            const res = await fetch(`${ALERTS_API}?lat=${lat}&lon=${lon}`, { signal });
            if (!res.ok) { na[name] = []; return; }
            const data = await res.json();
            // /alerts returns { alerts:[], weather:{}, geo:{} }
            na[name] = data.alerts  ?? [];
            nw[name] = data.weather ?? null;
            ng[name] = data.geo     ?? null;
          } catch { if (!signal.aborted) na[name] = []; }
        }));

        if (!signal.aborted) {
          setAlertsMap(prev  => ({ ...prev, ...na }));
          setWeatherMap(prev => ({ ...prev, ...nw }));
          setGeoMap(prev     => ({ ...prev, ...ng }));
        }
      }
    } finally {
      if (!signal.aborted) setLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    if (districts.length > 0) fetchDistrictAlerts(districts);
    return () => abortRef.current?.abort();
  }, [districts, fetchDistrictAlerts]);

  // ─── 3. Drill into district — blocks come straight from JSON ───────────────
  //        — No /zone API calls —
  const drillIntoDistrict = useCallback(async (districtName) => {
    const entry = biharGeo.find(d => d.district === districtName);
    if (!entry) return;

    setSelectedDistrict(districtName);
    setSelectedBlock(null);
    setDrillLevel('district');
    setBlockAlertsMap({});
    setBlockWeatherMap({});

    // Show district-level data in right panel immediately
    setPanelData({
      name:    districtName,
      alerts:  alertsMap[districtName]  ?? [],
      weather: weatherMap[districtName] ?? null,
      geo:     geoMap[districtName]     ?? null,
      level:   'district',
    });

    // ── Build block list directly from JSON (exact coordinates, unique names) ──
    const blocks = entry.blocks.map(b => ({
      name:      b.name,
      district:  districtName,
      latitude:  b.latitude,
      longitude: b.longitude,
    }));
    setBlockPoints(blocks);

    // ── Fetch alerts for each block in batches ────────────────────────────────
    setLoadingBlocks(true);
    if (blockAbortRef.current) blockAbortRef.current.abort();
    blockAbortRef.current = new AbortController();
    const { signal } = blockAbortRef.current;

    const BATCH = 5;
    try {
      for (let i = 0; i < blocks.length; i += BATCH) {
        if (signal.aborted) break;
        const batch = blocks.slice(i, i + BATCH);
        const ba = {}, bw = {};

        await Promise.allSettled(batch.map(async b => {
          try {
            const res = await fetch(`${ALERTS_API}?lat=${b.latitude}&lon=${b.longitude}`, { signal });
            if (!res.ok) { ba[b.name] = []; return; }
            const data = await res.json();
            ba[b.name] = data.alerts  ?? [];
            bw[b.name] = data.weather ?? null;
          } catch { if (!signal.aborted) ba[b.name] = []; }
        }));

        if (!signal.aborted) {
          setBlockAlertsMap(prev  => ({ ...prev, ...ba }));
          setBlockWeatherMap(prev => ({ ...prev, ...bw }));
        }
      }
    } finally {
      if (!signal.aborted) setLoadingBlocks(false);
    }
  }, [biharGeo, alertsMap, weatherMap, geoMap]);

  // ─── 4. Select a block ─────────────────────────────────────────────────────
  const selectBlock = useCallback((blockName) => {
    setSelectedBlock(blockName);
    setDrillLevel('block');
    setPanelData({
      name:    `${selectedDistrict} › ${blockName}`,
      alerts:  blockAlertsMap[blockName]  ?? [],
      weather: blockWeatherMap[blockName] ?? null,
      geo:     null,
      level:   'block',
    });
  }, [blockAlertsMap, blockWeatherMap, selectedDistrict]);

  // ─── 5. Back-navigation via breadcrumb ────────────────────────────────────
  const navigateTo = useCallback((level) => {
    if (level === 'state') {
      setDrillLevel('state');
      setSelectedDistrict(null);
      setSelectedBlock(null);
      setPanelData(null);
      setBlockPoints([]);
      blockAbortRef.current?.abort();
    } else if (level === 'district') {
      setDrillLevel('district');
      setSelectedBlock(null);
      setPanelData({
        name:    selectedDistrict,
        alerts:  alertsMap[selectedDistrict]  ?? [],
        weather: weatherMap[selectedDistrict] ?? null,
        geo:     geoMap[selectedDistrict]     ?? null,
        level:   'district',
      });
    }
  }, [selectedDistrict, alertsMap, weatherMap, geoMap]);

  // ─── 6. Unified click handler (map + sidebar share this) ───────────────────
  const handleSelect = useCallback((name) => {
    if (drillLevel === 'state')    drillIntoDistrict(name);
    if (drillLevel === 'district') selectBlock(name);
  }, [drillLevel, drillIntoDistrict, selectBlock]);

  // ─── Derived stats for topbar ──────────────────────────────────────────────
  const allAlerts   = Object.values(alertsMap).flat();
  const totalRed    = allAlerts.filter(a => alertLevel(a).includes('RED')).length;
  const totalYellow = allAlerts.filter(a => alertLevel(a).includes('YELLOW')).length;
  const affectedDist= Object.values(alertsMap).filter(v => v.length > 0).length;

  // What the map + sidebar display changes with drill level
  const mapPoints    = drillLevel === 'state' ? districts   : blockPoints;
  const mapAlerts    = drillLevel === 'state' ? alertsMap   : blockAlertsMap;
  const mapWeather   = drillLevel === 'state' ? weatherMap  : blockWeatherMap;
  const selectedName = drillLevel === 'block' ? selectedBlock : selectedDistrict;

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div style={{
      display:'flex', flexDirection:'column',
      height:'calc(100vh - 64px)', overflow:'hidden',
      fontFamily:"'Inter', system-ui, sans-serif",
    }}>

      {/* ═══ TOPBAR ══════════════════════════════════════════════════════════ */}
      <header style={{
        padding:'10px 18px',
        background:'#fff',
        borderBottom:'1px solid #E2E8F0',
        display:'flex', alignItems:'center', gap:14,
        flexShrink:0, flexWrap:'wrap',
        boxShadow:'0 1px 4px rgba(0,0,0,0.06)',
      }}>

        {/* Logo + Breadcrumb */}
        <div style={{ display:'flex', alignItems:'center', gap:10, flex:1, minWidth:200 }}>
          <div style={{
            width:38, height:38, borderRadius:11, flexShrink:0,
            background:'linear-gradient(135deg,#0F3D21,#2D7A4F)',
            display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.15rem',
          }}>🛡️</div>
          <div>
            <h1 style={{ margin:0, fontSize:'0.97rem', fontWeight:800, color:'#0F172A', letterSpacing:'-0.01em' }}>
              Pest &amp; Disease Dashboard
            </h1>
            <div style={{ display:'flex', alignItems:'center', gap:7, marginTop:2 }}>
              <Breadcrumb level={drillLevel} district={selectedDistrict} block={selectedBlock} onNavigate={navigateTo} />
              <span style={{
                fontSize:'0.58rem', fontWeight:800, letterSpacing:'0.07em',
                background: drillLevel==='state'?'#E8F5E9':drillLevel==='district'?'#EFF6FF':'#FFF3E0',
                color:      drillLevel==='state'?'#1B5E37':drillLevel==='district'?'#1D4ED8':'#B45309',
                borderRadius:20, padding:'1px 7px',
              }}>{drillLevel.toUpperCase()}</span>
              {(loadingAlerts || loadingBlocks) && (
                <span style={{ fontSize:'0.7rem', color:'#6366F1', display:'flex', alignItems:'center', gap:4 }}>
                  <span className="spinner-border spinner-border-sm" />
                  {loadingBlocks ? 'Loading blocks…' : 'Fetching alerts…'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Back button */}
        {drillLevel !== 'state' && (
          <button
            onClick={() => navigateTo(drillLevel === 'block' ? 'district' : 'state')}
            style={{
              height:32, padding:'0 12px',
              background:'#F1F5F9', color:'#374151',
              border:'1.5px solid #E2E8F0', borderRadius:8,
              fontSize:'0.78rem', fontWeight:600, cursor:'pointer',
              display:'flex', alignItems:'center', gap:5,
            }}
          >
            <i className="bi bi-arrow-left" />
            {drillLevel === 'block' ? `Back to ${selectedDistrict}` : 'Back to Uttar Pradesh'}
          </button>
        )}

        {/* Stats pills */}
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          {[
            { label:'Districts',  v:districts.length, c:'#1B5E37', bg:'#E8F5E9' },
            { label:'High Risk',  v:totalRed,         c:'#DC2626', bg:'#FEF2F2' },
            { label:'Watch',      v:totalYellow,      c:'#D97706', bg:'#FFFBEB' },
            { label:'Affected',   v:affectedDist,     c:'#6366F1', bg:'#EEF2FF', sfx:' dist' },
          ].map(s => (
            <div key={s.label} style={{
              background:s.bg, border:`1.5px solid ${s.c}22`,
              borderRadius:8, padding:'4px 10px', textAlign:'center',
            }}>
              <div style={{ fontSize:'1rem', fontWeight:800, color:s.c, lineHeight:1.2 }}>
                {s.v}{s.sfx || ''}
              </div>
              <div style={{ fontSize:'0.6rem', color:s.c, opacity:0.75, fontWeight:600 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display:'flex', gap:6, alignItems:'center' }}>
          <select
            value={filters.alertType}
            onChange={e => setFilters(f => ({ ...f, alertType: e.target.value }))}
            style={{ height:32, border:'1.5px solid #E2E8F0', borderRadius:8, fontSize:'0.78rem', padding:'0 8px', fontFamily:'inherit', outline:'none' }}
          >
            <option value="">All Types</option>
            <option value="Pest">Pest</option>
            <option value="Disease">Disease</option>
            <option value="Weed">Weed</option>
            <option value="Nutrient">Nutrient</option>
          </select>

          <select
            value={filters.crop}
            onChange={e => setFilters(f => ({ ...f, crop: e.target.value }))}
            style={{ height:32, border:'1.5px solid #E2E8F0', borderRadius:8, fontSize:'0.78rem', padding:'0 8px', fontFamily:'inherit', outline:'none' }}
          >
            <option value="">All Crops</option>
            {BIHAR_CROPS.map((c, i) => <option key={i} value={c}>{c}</option>)}
          </select>

          <button
            onClick={() => drillLevel === 'state'
              ? fetchDistrictAlerts(districts)
              : drillIntoDistrict(selectedDistrict)
            }
            disabled={loadingAlerts || loadingBlocks}
            style={{
              height:32, padding:'0 12px',
              background: (loadingAlerts || loadingBlocks) ? '#E2E8F0' : 'linear-gradient(135deg,#1B5E37,#2D7A4F)',
              color: (loadingAlerts || loadingBlocks) ? '#9CA3AF' : '#fff',
              border:'none', borderRadius:8,
              fontSize:'0.78rem', fontWeight:600, cursor:'pointer',
              display:'flex', alignItems:'center', gap:5,
            }}
          >
            <i className={`bi bi-arrow-clockwise${loadingAlerts ? ' spin' : ''}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* ═══ BODY ════════════════════════════════════════════════════════════ */}
      <div style={{
        flex:1, display:'grid',
        gridTemplateColumns:'264px 1fr 320px',
        overflow:'hidden', background:'#EFF3EE',
      }}>

        {/* LEFT: Sidebar */}
        <div style={{ padding:'10px 6px 10px 10px', overflow:'hidden' }}>
          <Sidebar
            points={mapPoints}
            alertsMap={mapAlerts}
            weatherMap={mapWeather}
            selectedName={selectedName}
            onSelect={handleSelect}
            filters={filters}
            onFilterChange={setFilters}
            drillLevel={drillLevel}
            selectedDistrict={selectedDistrict}
            loadingBlocks={loadingBlocks}
          />
        </div>

        {/* CENTER: Map */}
        <div style={{ padding:'10px 6px', overflow:'hidden', position:'relative' }}>
          <div style={{
            height:'100%', borderRadius:14, overflow:'hidden',
            boxShadow:'0 4px 20px rgba(0,0,0,0.09)',
            border:'1px solid #DDE3D5', position:'relative',
          }}>
            <PestMap
              points={mapPoints}
              alertsMap={mapAlerts}
              weatherMap={mapWeather}
              selectedName={selectedName}
              onSelect={handleSelect}
              filters={filters}
              drillLevel={drillLevel}
              biharBounds={BIHAR_BOUNDS}
            />
            {(loadingAlerts || loadingBlocks) && (
              <div style={{
                position:'absolute', top:12, right:12, zIndex:1001,
                background:'rgba(255,255,255,0.95)', borderRadius:8,
                padding:'5px 12px', fontSize:'0.74rem', fontWeight:500, color:'#374151',
                display:'flex', alignItems:'center', gap:6,
                boxShadow:'0 2px 8px rgba(0,0,0,0.12)',
              }}>
                <div className="spinner-border spinner-border-sm text-success" />
                {loadingBlocks ? 'Loading block data…' : 'Fetching alerts…'}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Detail panel */}
        <div style={{ padding:'10px 10px 10px 6px', overflow:'hidden' }}>
          <DetailPanel
            data={panelData}
            drillLevel={drillLevel}
            filters={filters}
            onClose={() => navigateTo(drillLevel === 'block' ? 'district' : 'state')}
          />
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; display: inline-block; }
        * { box-sizing: border-box; }
      `}</style>
    </div>
  );
}

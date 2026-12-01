'use client';

import { useState } from 'react';

// ─── Risk helpers ─────────────────────────────────────────────────────────────
const alertLevel = a =>
  (a.weather_triggered_level || a.original_alert_level || '').toUpperCase();

function getRisk(alerts = []) {
  if (!alerts?.length) return 'none';
  if (alerts.some(a => alertLevel(a).includes('RED')))    return 'red';
  if (alerts.some(a => alertLevel(a).includes('YELLOW'))) return 'yellow';
  return 'advisory';
}

const RISK_META = {
  red:      { icon:'bi-exclamation-octagon-fill', color:'#DC2626', bg:'#FEF2F2', border:'#FECACA', label:'High Risk' },
  yellow:   { icon:'bi-exclamation-triangle-fill',color:'#D97706', bg:'#FFFBEB', border:'#FDE68A', label:'Watch'    },
  advisory: { icon:'bi-info-circle-fill',          color:'#1D4ED8', bg:'#EFF6FF', border:'#BFDBFE', label:'Advisory' },
  none:     { icon:'bi-check-circle-fill',          color:'#16A34A', bg:'#F0FDF4', border:'#BBF7D0', label:'Clear'   },
};

// ─── District/Block row ───────────────────────────────────────────────────────
function LocationRow({ name, alerts, isSelected, onSelect, isBlock }) {
  const risk  = getRisk(alerts);
  const meta  = RISK_META[risk];
  const reds  = alerts.filter(a => alertLevel(a).includes('RED')).length;
  const yellows = alerts.filter(a => alertLevel(a).includes('YELLOW')).length;

  return (
    <div
      onClick={() => onSelect(name)}
      style={{
        display:'flex', alignItems:'center', gap:8,
        padding:'9px 10px', borderRadius:9, marginBottom:3,
        cursor:'pointer',
        background: isSelected ? meta.bg : 'transparent',
        border: `1.5px solid ${isSelected ? meta.border : 'transparent'}`,
        transition:'all 0.15s ease',
      }}
      className="loc-row"
    >
      <i className={`bi ${meta.icon}`} style={{ color:meta.color, fontSize:'0.95rem', flexShrink:0 }} />
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontWeight:600, fontSize:'0.83rem', color:'#1e293b', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
          {name}
        </div>
        <div style={{ fontSize:'0.7rem', color:'#64748b', marginTop:1 }}>
          {alerts.length === 0 ? 'No active alerts' : `${alerts.length} alert${alerts.length > 1 ? 's' : ''}`}
          {isBlock ? '' : ' · Click to drill in'}
        </div>
      </div>
      <div style={{ display:'flex', gap:3, flexShrink:0 }}>
        {reds > 0 && (
          <span style={{ background:'#EF4444', color:'#fff', borderRadius:5, padding:'1px 5px', fontSize:'0.68rem', fontWeight:700 }}>
            {reds}
          </span>
        )}
        {yellows > 0 && (
          <span style={{ background:'#F59E0B', color:'#1a1a1a', borderRadius:5, padding:'1px 5px', fontSize:'0.68rem', fontWeight:700 }}>
            {yellows}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function OutbreakSidebar({
  points = [],
  alertsMap = {},
  weatherMap = {},
  selectedName,
  onSelect,
  filters = {},
  onFilterChange,
  drillLevel = 'state',
  selectedDistrict = null,
  loadingBlocks = false,
}) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('risk');

  // ── Build filtered + sorted list ─────────────────────────────────────────
  // Blocks from JSON are unique per district — no dedup needed.
  let rows = points
    .filter(pt => (pt.name ?? pt.district ?? '') !== '')
    .map(pt => {
      const name = pt.name ?? pt.district ?? '';
      let alerts = alertsMap[name] ?? pt.alerts ?? [];
      if (filters.alertType) {
        alerts = alerts.filter(a =>
          (a.problem_type || '').toLowerCase().includes(filters.alertType.toLowerCase()));
      }
      if (filters.crop) {
        alerts = alerts.filter(a =>
          (a.crop || a.crop_name || '').toLowerCase().includes(filters.crop.toLowerCase()));
      }
      return { name, alerts };
    })
    .filter(r => r.name.toLowerCase().includes(search.toLowerCase()));

  if (sortBy === 'risk') {
    const ord = { red:0, yellow:1, advisory:2, none:3 };
    rows.sort((a, b) => (ord[getRisk(a.alerts)] ?? 4) - (ord[getRisk(b.alerts)] ?? 4));
  } else if (sortBy === 'alerts') {
    rows.sort((a, b) => b.alerts.length - a.alerts.length);
  } else {
    rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  // ── Summary counts ───────────────────────────────────────────────────────
  const allAlerts  = Object.values(alertsMap).flat();
  const totalRed   = allAlerts.filter(a => alertLevel(a).includes('RED')).length;
  const totalYellow= allAlerts.filter(a => alertLevel(a).includes('YELLOW')).length;
  const affected   = Object.values(alertsMap).filter(v => v.length > 0).length;

  const LABEL = {
    state:    { title:'District Monitor', sub:'Uttar Pradesh · All 75 Districts' },
    district: { title:'Block Monitor',    sub:`${selectedDistrict ?? ''} · All Blocks` },
    block:    { title:'Block Detail',     sub:`${selectedDistrict ?? ''} › ${selectedName ?? ''}` },
  }[drillLevel];

  return (
    <div style={{
      display:'flex', flexDirection:'column', height:'100%',
      background:'#fff', borderRadius:14, border:'1px solid #E2E8F0', overflow:'hidden',
    }}>
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div style={{
        padding:'14px 14px 0',
        background:'linear-gradient(135deg,#0F3D21 0%,#1B5E37 100%)',
        color:'#fff', flexShrink:0,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10 }}>
          <i className={`bi ${drillLevel==='state'?'bi-shield-exclamation':drillLevel==='district'?'bi-grid-3x3-gap-fill':'bi-house-fill'}`}
             style={{ fontSize:'1.1rem', color:'#4ade80', flexShrink:0 }} />
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontWeight:700, fontSize:'0.88rem' }}>{LABEL.title}</div>
            <div style={{ fontSize:'0.67rem', opacity:0.65, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{LABEL.sub}</div>
          </div>
        </div>

        {/* Summary pills */}
        <div style={{ display:'flex', gap:5, marginBottom:12, flexWrap:'wrap' }}>
          {[
            { label:'Red',      v:totalRed,    bg:'rgba(239,68,68,0.2)',   border:'rgba(239,68,68,0.4)',    color:'#fca5a5' },
            { label:'Yellow',   v:totalYellow, bg:'rgba(245,158,11,0.2)',  border:'rgba(245,158,11,0.4)',   color:'#fde68a' },
            { label:'Affected', v:affected,    bg:'rgba(74,222,128,0.2)',  border:'rgba(74,222,128,0.4)',   color:'#86efac', suffix:' dist' },
          ].map(s => (
            <div key={s.label} style={{
              background:s.bg, border:`1px solid ${s.border}`,
              borderRadius:20, padding:'2px 9px',
              fontSize:'0.72rem', fontWeight:600, color:s.color,
              display:'flex', alignItems:'center', gap:4,
            }}>
              <span style={{ width:6, height:6, borderRadius:'50%', background:s.color, display:'inline-block' }} />
              {s.v}{s.suffix || ''} {s.label}
            </div>
          ))}
        </div>
      </div>

      {/* ── Search + Sort ────────────────────────────────────────────────── */}
      <div style={{ padding:'10px 10px 6px', borderBottom:'1px solid #F1F5F9', flexShrink:0 }}>
        <div style={{ position:'relative', marginBottom:6 }}>
          <i className="bi bi-search" style={{
            position:'absolute', left:9, top:'50%', transform:'translateY(-50%)',
            color:'#9ca3af', fontSize:'0.78rem',
          }} />
          <input
            type="text"
            placeholder={`Search ${drillLevel === 'state' ? 'district' : 'block'}…`}
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width:'100%', paddingLeft:28, paddingRight:8,
              height:32, border:'1.5px solid #e2e8f0', borderRadius:8,
              fontSize:'0.78rem', color:'#374151', outline:'none',
              fontFamily:'inherit',
            }}
          />
        </div>
        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          style={{
            width:'100%', height:30, border:'1.5px solid #e2e8f0', borderRadius:8,
            fontSize:'0.74rem', color:'#374151', padding:'0 8px',
            outline:'none', fontFamily:'inherit', cursor:'pointer',
          }}
        >
          <option value="risk">Sort by Risk</option>
          <option value="alerts">Sort by Alerts</option>
          <option value="name">Sort by Name</option>
        </select>
      </div>

      {/* ── List ────────────────────────────────────────────────────────── */}
      <div style={{ flex:1, overflowY:'auto', padding:'6px 8px' }}>
        {loadingBlocks
          ? Array.from({ length:8 }).map((_, i) => (
              <div key={i} style={{
                height:48, borderRadius:9, background:'#f1f5f9',
                marginBottom:3, animation:'pulse 1.5s infinite',
              }} />
            ))
          : rows.length > 0
            ? rows.map(({ name, alerts }, idx) => (
                <LocationRow
                  key={`${name}-${idx}`}
                  name={name}
                  alerts={alerts}
                  isSelected={selectedName === name}
                  onSelect={onSelect}
                  isBlock={drillLevel !== 'state'}
                />
              ))
            : (
              <div style={{ textAlign:'center', padding:'28px 16px', color:'#9ca3af' }}>
                <i className="bi bi-search" style={{ fontSize:'1.8rem', display:'block', marginBottom:8 }} />
                <div style={{ fontSize:'0.82rem' }}>No results match your filters</div>
              </div>
            )
        }
      </div>

      <style>{`
        .loc-row:hover { background: #f8fafc !important; border-color: #e2e8f0 !important; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
      `}</style>
    </div>
  );
}

'use client';

// ─── Risk helpers ─────────────────────────────────────────────────────────────
const alertLevel = a =>
  (a.weather_triggered_level || a.original_alert_level || '').toUpperCase();

const ALERT_COLORS = {
  RED:    { bg:'#FEF2F2', border:'#FECACA', accent:'#DC2626', text:'#991B1B', badge:'#EF4444', badgeText:'#fff',    label:'HIGH RISK' },
  YELLOW: { bg:'#FFFBEB', border:'#FDE68A', accent:'#D97706', text:'#92400E', badge:'#F59E0B', badgeText:'#1a1a1a', label:'WATCH'     },
  BLUE:   { bg:'#EFF6FF', border:'#BFDBFE', accent:'#1D4ED8', text:'#1E40AF', badge:'#3B82F6', badgeText:'#fff',    label:'ADVISORY'  },
};

function alertMeta(alert) {
  const lv = alertLevel(alert);
  if (lv.includes('RED'))    return ALERT_COLORS.RED;
  if (lv.includes('YELLOW')) return ALERT_COLORS.YELLOW;
  return ALERT_COLORS.BLUE;
}

// ─── Weather Card ─────────────────────────────────────────────────────────────
function WeatherCard({ weather }) {
  if (!weather) return null;
  const items = [
    { icon:'bi-thermometer-half', label:'Temperature', value:`${weather.temp_current_C ?? '—'}°C`,         color:'#EF4444' },
    { icon:'bi-droplet-half',     label:'Humidity',    value:`${weather.rh_morning_pct ?? '—'}%`,           color:'#3B82F6' },
    { icon:'bi-cloud-rain-fill',  label:'Rainfall 3d', value:`${weather.rainfall_3day_mm ?? '—'} mm`,       color:'#06B6D4' },
    { icon:'bi-wind',             label:'Wind',         value:`${weather.wind_speed_kmh ?? '—'} km/h`,       color:'#8B5CF6' },
  ];
  return (
    <div style={{
      background:'linear-gradient(135deg,#1565C0,#1976D2 50%,#42A5F5)',
      borderRadius:12, padding:14, color:'#fff', marginBottom:14,
      position:'relative', overflow:'hidden',
    }}>
      <div style={{ position:'absolute', top:-16, right:-16, width:80, height:80, background:'rgba(255,255,255,0.07)', borderRadius:'50%' }} />
      <div style={{ fontSize:'0.68rem', opacity:0.7, textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:8 }}>
        Current Weather
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
        {items.map(item => (
          <div key={item.label} style={{ background:'rgba(255,255,255,0.12)', borderRadius:9, padding:'9px 10px', backdropFilter:'blur(4px)' }}>
            <div style={{ display:'flex', alignItems:'center', gap:5, marginBottom:2 }}>
              <i className={`bi ${item.icon}`} style={{ fontSize:'0.8rem', opacity:0.8 }} />
              <span style={{ fontSize:'0.67rem', opacity:0.75 }}>{item.label}</span>
            </div>
            <div style={{ fontSize:'1.1rem', fontWeight:700 }}>{item.value}</div>
          </div>
        ))}
      </div>
      {weather.condition && (
        <div style={{ marginTop:10, fontSize:'0.77rem', opacity:0.8, fontStyle:'italic', textTransform:'capitalize' }}>
          {weather.condition}
        </div>
      )}
    </div>
  );
}

// ─── Alert Card ───────────────────────────────────────────────────────────────
function AlertCard({ alert, index }) {
  const m = alertMeta(alert);
  const cropName = alert.crop || alert.crop_name || '';
  return (
    <div style={{
      background:m.bg, border:`1.5px solid ${m.border}`,
      borderRadius:11, padding:'12px 14px', marginBottom:10,
      borderLeft:`4px solid ${m.accent}`,
      animation:`fadeUp 0.3s ease ${index * 0.04}s both`,
    }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
        <div style={{ flex:1, paddingRight:8 }}>
          <div style={{ fontWeight:700, fontSize:'0.86rem', color:m.text, marginBottom:2 }}>
            {alert.problem_name || 'Unknown Issue'}
          </div>
          {cropName && (
            <div style={{
              display:'inline-flex', alignItems:'center', gap:3,
              background:'rgba(255,255,255,0.7)', border:`1px solid ${m.border}`,
              borderRadius:20, padding:'1px 7px',
              fontSize:'0.7rem', fontWeight:600, color:m.accent,
            }}>
              🌾 {cropName}
            </div>
          )}
        </div>
        <span style={{
          background:m.badge, color:m.badgeText,
          borderRadius:5, padding:'3px 7px',
          fontSize:'0.65rem', fontWeight:800, letterSpacing:'0.05em',
          flexShrink:0, whiteSpace:'nowrap',
        }}>{m.label}</span>
      </div>

      {alert.problem_type && (
        <div style={{ fontSize:'0.74rem', color:m.text, opacity:0.7, marginBottom:6 }}>
          <i className="bi bi-tag me-1" />{alert.problem_type}
          {alert.crop_family ? ` · ${alert.crop_family}` : ''}
        </div>
      )}

      {(alert.recommendation || alert.advisory) && (
        <div style={{ background:'rgba(255,255,255,0.6)', borderRadius:7, padding:'8px 10px', fontSize:'0.77rem', color:'#374151', marginBottom:8, lineHeight:1.5 }}>
          <div style={{ fontWeight:600, fontSize:'0.68rem', textTransform:'uppercase', letterSpacing:'0.06em', color:m.accent, marginBottom:3 }}>
            <i className="bi bi-lightbulb-fill me-1" />Recommendation
          </div>
          {alert.recommendation || alert.advisory}
          {alert.ipm_strategy && (
            <div style={{ marginTop:4, fontSize:'0.7rem', color:'#64748b', fontStyle:'italic' }}>
              IPM: {alert.ipm_strategy}
            </div>
          )}
        </div>
      )}

      {(alert.insecticide || alert.fungicide) && (
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
          {alert.insecticide && (
            <div style={{ background:'rgba(255,255,255,0.6)', borderRadius:7, padding:'7px 9px', fontSize:'0.72rem', color:'#374151' }}>
              <div style={{ fontSize:'0.63rem', color:'#6B7280', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:2 }}>
                🧪 Insecticide
              </div>
              {alert.insecticide}
            </div>
          )}
          {alert.fungicide && (
            <div style={{ background:'rgba(255,255,255,0.6)', borderRadius:7, padding:'7px 9px', fontSize:'0.72rem', color:'#374151' }}>
              <div style={{ fontSize:'0.63rem', color:'#6B7280', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:2 }}>
                🌿 Fungicide
              </div>
              {alert.fungicide}
            </div>
          )}
        </div>
      )}

      {alert.risk_score != null && (
        <div style={{ marginTop:8, display:'flex', alignItems:'center', gap:6 }}>
          <div style={{ fontSize:'0.67rem', color:'#64748b' }}>Risk Score</div>
          <div style={{ flex:1, height:4, background:'#e2e8f0', borderRadius:4 }}>
            <div style={{ width:`${(alert.risk_score/5)*100}%`, height:'100%', background:m.accent, borderRadius:4 }} />
          </div>
          <div style={{ fontSize:'0.67rem', fontWeight:700, color:m.accent }}>{alert.risk_score}/5</div>
        </div>
      )}
    </div>
  );
}

// ─── Zone Card ────────────────────────────────────────────────────────────────
function ZoneCard({ geo, agroZone, zone }) {
  if (!geo && !zone) return null;
  const state    = geo?.state    ?? 'Uttar Pradesh';
  const district = geo?.district ?? '';
  const zoneCode = geo?.zone ?? zone ?? '';
  const agro     = geo?.agro_climatic_zone ?? agroZone ?? '';
  return (
    <div style={{
      background:'linear-gradient(135deg,#064E3B,#065F46)',
      borderRadius:11, padding:'10px 12px', color:'#fff', marginBottom:14,
    }}>
      <div style={{ fontSize:'0.67rem', opacity:0.65, textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:6 }}>
        📍 Location
      </div>
      <div style={{ fontSize:'0.85rem', fontWeight:700 }}>
        {[state, district].filter(Boolean).join(' › ')}
      </div>
      {zoneCode && (
        <div style={{ marginTop:4, display:'flex', gap:6, flexWrap:'wrap' }}>
          <span style={{ background:'rgba(255,255,255,0.15)', borderRadius:20, padding:'2px 8px', fontSize:'0.7rem' }}>
            Zone: {zoneCode}
          </span>
          {agro && (
            <span style={{ background:'rgba(255,255,255,0.15)', borderRadius:20, padding:'2px 8px', fontSize:'0.7rem' }}>
              {agro}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Panel ───────────────────────────────────────────────────────────────
export default function AlertDetailPanel({ data, drillLevel, filters = {}, onClose }) {
  if (!data) {
    const icons = { state:'🗺️', district:'📍', block:'🏘️' };
    const prompts = {
      state:    'Click a district on the map or sidebar to see pest & disease alerts.',
      district: 'Click a block marker to view block-level alerts.',
      block:    'Select a village for granular data.',
    };
    return (
      <div style={{
        height:'100%', display:'flex', flexDirection:'column',
        alignItems:'center', justifyContent:'center',
        background:'#fff', borderRadius:14, border:'1px solid #E2E8F0',
        padding:28, textAlign:'center',
      }}>
        <div style={{
          width:68, height:68, borderRadius:18,
          background:'linear-gradient(135deg,#E8F5E9,#E3F2FD)',
          display:'flex', alignItems:'center', justifyContent:'center',
          fontSize:'1.9rem', marginBottom:14,
        }}>
          {icons[drillLevel] ?? '🗺️'}
        </div>
        <div style={{ fontWeight:700, fontSize:'0.95rem', color:'#374151', marginBottom:6 }}>
          {drillLevel === 'state' ? 'Select a District' : drillLevel === 'district' ? 'Select a Block' : 'Select a Village'}
        </div>
        <div style={{ fontSize:'0.8rem', color:'#9CA3AF', lineHeight:1.6 }}>
          {prompts[drillLevel]}
        </div>
      </div>
    );
  }

  // Apply active filters for display
  let alerts = data.alerts ?? [];
  if (filters.alertType) {
    alerts = alerts.filter(a =>
      (a.problem_type || '').toLowerCase().includes(filters.alertType.toLowerCase()));
  }
  if (filters.crop) {
    alerts = alerts.filter(a =>
      (a.crop || a.crop_name || '').toLowerCase().includes(filters.crop.toLowerCase()));
  }

  const reds    = alerts.filter(a => alertLevel(a).includes('RED')).length;
  const yellows = alerts.filter(a => alertLevel(a).includes('YELLOW')).length;
  const others  = alerts.length - reds - yellows;

  return (
    <div style={{
      display:'flex', flexDirection:'column', height:'100%',
      background:'#fff', borderRadius:14, border:'1px solid #E2E8F0', overflow:'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding:'14px 14px 12px',
        background:'linear-gradient(135deg,#0F3D21 0%,#1B5E37 100%)',
        color:'#fff', flexShrink:0,
      }}>
        <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:8 }}>
          <div style={{ flex:1, paddingRight:8 }}>
            <div style={{ fontWeight:800, fontSize:'0.94rem', lineHeight:1.3 }}>{data.name}</div>
            <div style={{ fontSize:'0.68rem', opacity:0.65, marginTop:2 }}>
              Uttar Pradesh, India · {data.level === 'district' ? 'District' : 'Block'} View
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              style={{
                background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.2)',
                color:'#fff', borderRadius:7, width:28, height:28,
                cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center',
                fontSize:'0.82rem', flexShrink:0,
              }}
            >
              <i className="bi bi-x-lg" />
            </button>
          )}
        </div>
        {/* Alert summary badges */}
        <div style={{ display:'flex', gap:6 }}>
          {[
            { v:reds,    label:'High Risk', bg:'rgba(239,68,68,0.25)',  border:'rgba(239,68,68,0.5)',  color:'#fca5a5' },
            { v:yellows, label:'Watch',     bg:'rgba(245,158,11,0.25)', border:'rgba(245,158,11,0.5)', color:'#fde68a' },
            { v:others,  label:'Advisory',  bg:'rgba(59,130,246,0.25)', border:'rgba(59,130,246,0.5)', color:'#bfdbfe' },
          ].map(s => (
            <div key={s.label} style={{
              flex:1, background:s.bg, border:`1px solid ${s.border}`,
              borderRadius:7, padding:'5px 7px', textAlign:'center',
            }}>
              <div style={{ fontSize:'1rem', fontWeight:800, color:s.color }}>{s.v}</div>
              <div style={{ fontSize:'0.62rem', color:s.color, opacity:0.85, fontWeight:600 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Scrollable body */}
      <div style={{ flex:1, overflowY:'auto', padding:'12px 12px' }}>
        <ZoneCard geo={data.geo} agroZone={data.agroZone} zone={data.zone} />
        <WeatherCard weather={data.weather} />

        {alerts.length === 0 ? (
          <div style={{
            textAlign:'center', padding:'24px 14px',
            background:'#F0FDF4', borderRadius:12, border:'1.5px solid #BBF7D0',
          }}>
            <i className="bi bi-check-circle-fill" style={{ fontSize:'2rem', color:'#22C55E', marginBottom:8, display:'block' }} />
            <div style={{ fontWeight:700, color:'#14532D', marginBottom:4 }}>All Clear</div>
            <div style={{ fontSize:'0.78rem', color:'#16A34A' }}>No active pest or disease alerts{filters.alertType || filters.crop ? ' for selected filters' : ''}</div>
          </div>
        ) : (
          <>
            <div style={{ fontSize:'0.68rem', fontWeight:700, color:'#6B7280', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:8 }}>
              Active Alerts ({alerts.length})
            </div>
            {alerts.map((a, i) => <AlertCard key={i} alert={a} index={i} />)}
          </>
        )}
      </div>

      {/* Footer */}
      <div style={{ padding:'10px 12px', borderTop:'1px solid #F1F5F9', display:'flex', gap:6, flexShrink:0 }}>
        <button
          style={{
            flex:1, background:'linear-gradient(135deg,#1B5E37,#2D7A4F)',
            color:'#fff', border:'none', borderRadius:9, padding:9,
            fontSize:'0.78rem', fontWeight:600, cursor:'pointer',
            display:'flex', alignItems:'center', justifyContent:'center', gap:5,
          }}
          className="broadcast-btn"
        >
          <i className="bi bi-megaphone-fill" /> Broadcast Alert
        </button>
        <button
          style={{
            background:'#F8FAFC', color:'#374151',
            border:'1.5px solid #E2E8F0', borderRadius:9,
            padding:'9px 12px', fontSize:'0.78rem', fontWeight:600, cursor:'pointer',
            display:'flex', alignItems:'center', gap:5,
          }}
        >
          <i className="bi bi-download" /> Export
        </button>
      </div>

      <style>{`
        .broadcast-btn:hover {
          background: linear-gradient(135deg,#2D7A4F,#4CAF6E) !important;
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(27,94,55,0.3);
        }
        @keyframes fadeUp {
          from { opacity:0; transform:translateY(8px); }
          to   { opacity:1; transform:translateY(0); }
        }
      `}</style>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { withBase } from '../lib/basePath';

const LayerPanel = dynamic(
  () => import('../components/satellite/LayerPanel'),
  { ssr: false, loading: () => <Spinner label="Loading satellite view…" /> }
);

// ─── Fixed polygon ───────────────────────────────────────────────────────────
const POLYGON_ID = '6a7191330ece80bf4ce037b7';
const DAYS = 30;

// ─── Tiny shared components ───────────────────────────────────────────────────
function Spinner({ label = 'Loading…' }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: 340, gap: 16
    }}>
      <div className="sat-orbit"><div className="sat-dot" /></div>
      <span style={{
        fontSize: '0.88rem', fontWeight: 600,
        color: 'var(--agri-text-secondary, #546E54)',
        display: 'flex', alignItems: 'center', gap: 8
      }}>
        <i className="bi bi-broadcast-pin" />{label}
      </span>
    </div>
  );
}

function InfoChip({ icon, label, value, accent }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.15)',
      borderRadius: 12, padding: '10px 16px', backdropFilter: 'blur(4px)',
    }}>
      <i className={`bi ${icon}`} style={{ fontSize: '1.15rem', color: accent || '#a6d96a' }} />
      <div>
        <div style={{ fontSize: '1rem', fontWeight: 800, color: '#fff', lineHeight: 1.15 }}>{value}</div>
        <div style={{
          fontSize: '0.65rem', color: 'rgba(255,255,255,0.6)',
          textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600
        }}>{label}</div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function SatelliteMonitoringPage() {
  const [plot, setPlot] = useState(null);   // { polygonId, boundary, meta }
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [errMsg, setErrMsg] = useState('');
  const [agroConfig, setAgroConfig] = useState(null); // { appId, baseUrl }

  // Fetch runtime config and polygon info from AgroMonitoring
  useEffect(() => {
    async function loadConfigAndPolygon() {
      try {
        const cfgRes = await fetch(withBase('/api/agro/config'));
        const cfg = await cfgRes.json();
        setAgroConfig(cfg);

        if (!cfg?.appId) {
          setPlot({ polygonId: POLYGON_ID, boundary: null });
          setStatus('ready');
          return;
        }

        const baseUrl = cfg.baseUrl || 'https://api.agromonitoring.com/agro/1.0';
        const url = `${baseUrl}/polygons/${POLYGON_ID}?appid=${encodeURIComponent(cfg.appId)}`;

        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || `HTTP ${res.status}`);

        const boundary = data.geo_json || null;
        const area = data.area;       // m²
        const name = data.name || `Polygon ${POLYGON_ID.slice(0, 8)}`;
        const createdAt = data.created_at;

        setPlot({
          polygonId: POLYGON_ID,
          boundary,
          meta: { name, area, createdAt },
        });
        setStatus('ready');
      } catch (err) {
        setPlot({ polygonId: POLYGON_ID, boundary: null });
        setErrMsg(err?.message || 'Could not fetch polygon info');
        setStatus('ready');
      }
    }

    loadConfigAndPolygon();
  }, []);

  const ACRES_PER_HECTARE = 2.47105381;
  const areaHa = plot?.meta?.area ? (plot.meta.area).toFixed(2) : null;
  const areaAc = plot?.meta?.area ? (plot.meta.area * ACRES_PER_HECTARE).toFixed(2) : null;

  return (
    <>
      {/* ── Scoped styles ──────────────────────────────────────────────── */}
      <style>{`
        .sat-page { display:flex; flex-direction:column; min-height:calc(100vh - var(--topnav-height,64px)); background:var(--agri-bg,#F4F7F0); }

        /* Hero */
        .sat-hero {
          background: linear-gradient(135deg, #0F3D21 0%, #1B5E37 55%, #2D7A4F 100%);
          color: #fff;
          padding: 32px 36px 28px;
          position: relative;
          overflow: hidden;
        }
        .sat-hero::before {
          content: '';
          position: absolute;
          inset: 0;
          background: url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.03'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E");
        }
        .sat-hero::after {
          content: '';
          position: absolute;
          top: -80px; right: -80px;
          width: 320px; height: 320px;
          border-radius: 50%;
          background: rgba(76,175,110,0.10);
        }
        .sat-hero-inner {
          position: relative;
          z-index: 1;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 24px;
          flex-wrap: wrap;
        }
        .sat-hero-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255,255,255,0.12);
          border: 1px solid rgba(255,255,255,0.2);
          border-radius: 20px;
          padding: 4px 14px;
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.07em;
          text-transform: uppercase;
          margin-bottom: 10px;
        }
        .sat-hero-title {
          font-size: 1.75rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          margin: 0 0 6px;
        }
        .sat-hero-sub {
          font-size: 0.88rem;
          color: rgba(255,255,255,0.65);
          margin: 0 0 6px;
        }
        .sat-polygon-id-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 8px;
        }
        .sat-polygon-id-label {
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          font-weight: 700;
          color: rgba(255,255,255,0.5);
        }
        .sat-polygon-id-val {
          font-size: 0.82rem;
          font-weight: 600;
          font-family: 'Courier New', monospace;
          background: rgba(255,255,255,0.1);
          border: 1px solid rgba(255,255,255,0.18);
          border-radius: 6px;
          padding: 3px 10px;
          color: #a6d96a;
          letter-spacing: 0.04em;
        }
        .sat-chips-row {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          align-items: flex-start;
        }

        /* Warning banner */
        .sat-warn-bar {
          padding: 11px 28px;
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.84rem;
          font-weight: 500;
        }

        /* Panel wrapper */
        .sat-panel-wrap { padding: 28px 36px; flex: 1; }
        .sat-panel-card {
          background: #fff;
          border-radius: 18px;
          border: 1px solid var(--agri-border-light, #E8F0E8);
          box-shadow: 0 6px 32px rgba(27,94,55,0.08);
          overflow: hidden;
        }
        .sat-panel-header {
          background: linear-gradient(90deg, #F3F8F3, #fff);
          border-bottom: 1px solid var(--agri-border-light, #E8F0E8);
          padding: 16px 22px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .sat-panel-title {
          display: flex;
          align-items: center;
          gap: 9px;
          font-weight: 700;
          font-size: 1rem;
          color: var(--agri-text-primary, #1A2E1A);
        }
        .sat-panel-title i { color: var(--agri-primary, #1B5E37); font-size: 1.1rem; }
        .sat-panel-badge {
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.06em;
          background: var(--agri-primary-bg, #E8F5E9);
          color: var(--agri-primary, #1B5E37);
          border-radius: 20px;
          padding: 4px 12px;
          text-transform: uppercase;
        }

        /* Loader */
        .sat-orbit {
          width: 50px; height: 50px;
          border-radius: 50%;
          border: 3px solid rgba(27,94,55,0.12);
          border-top-color: #2D7A4F;
          animation: satSpin 0.85s linear infinite;
          position: relative;
        }
        .sat-dot {
          position: absolute;
          top: -5px; left: 50%;
          transform: translateX(-50%);
          width: 11px; height: 11px;
          border-radius: 50%;
          background: #2D7A4F;
        }
        @keyframes satSpin { to { transform: rotate(360deg); } }

        /* Leaflet map height in LayerPanel */
        .satellite-map-shell { height: 460px; min-height: 320px; }
        @media (min-width: 1280px) { .satellite-map-shell { height: 560px; } }
        .satellite-insight-card { padding: 22px; }
      `}</style>

      <div className="sat-page">
        {/* ── Hero ─────────────────────────────────────────── */}
        <div className="sat-hero">
          <div className="sat-hero-inner">
            <div>
              <div className="sat-hero-badge">
                <i className="bi bi-bandaid" />
                Sentinel-2 &amp; Landsat 8
              </div>
              <h1 className="sat-hero-title">
                {plot?.meta?.name || 'Satellite Field Monitor'}
              </h1>
              <p className="sat-hero-sub">
                Crop health, moisture &amp; biomass insights from space — updated every 3–5 days
              </p>
              <div className="sat-polygon-id-row">
                <span className="sat-polygon-id-label">Polygon ID</span>
                <span className="sat-polygon-id-val">{POLYGON_ID}</span>
                <span className="sat-polygon-id-label">&nbsp;·&nbsp; {DAYS}-day window</span>
              </div>
            </div>

            <div className="sat-chips-row">
              {areaHa && (
                <InfoChip icon="bi-map-fill" label="Area" value={`${areaHa} ha`} accent="#67d7f0" />
              )}
              {areaAc && (
                <InfoChip icon="bi-rulers" label="Acres" value={`${areaAc} ac`} accent="#FFD180" />
              )}
              <InfoChip icon="bi-calendar3" label="Day Window" value={`${DAYS} days`} accent="#CF9FFF" />
            </div>
          </div>
        </div>

        {/* ── Warnings ─────────────────────────────────────── */}
        {status !== 'loading' && !agroConfig?.appId && (
          <div className="sat-warn-bar"
            style={{ background: 'linear-gradient(90deg,#FFF3E0,#FFFBEF)', borderLeft: '4px solid #F5A623', color: '#7C4A00' }}>
            <i className="bi bi-exclamation-triangle-fill" style={{ color: '#F5A623', fontSize: '1.05rem' }} />
            <span>
              <strong>API not configured.</strong>{' '}
              Add <code>NEXT_PUBLIC_AGROMONITORING_APP_ID</code> to <code>/etc/agriconnect/secrets/agriconnect.env</code> (or <code>.env.local</code>) and restart.
            </span>
          </div>
        )}

        {errMsg && (
          <div className="sat-warn-bar"
            style={{ background: '#FFF8F8', borderLeft: '4px solid #E53935', color: '#7C1010' }}>
            <i className="bi bi-exclamation-circle-fill" style={{ color: '#E53935', fontSize: '1.05rem' }} />
            <span><strong>Polygon fetch warning:</strong> {errMsg} — satellite imagery will still load below.</span>
          </div>
        )}

        {/* ── Satellite Panel ───────────────────────────────── */}
        <div className="sat-panel-wrap">
          <div className="sat-panel-card">
            <div className="sat-panel-header">
              <div className="sat-panel-title">
                <i className="bi bi-globe-americas" />
                Satellite Layer Analysis
                <span style={{ fontWeight: 400, fontSize: '0.82rem', color: 'var(--agri-text-muted,#8FA98F)' }}>
                  — polygon {POLYGON_ID.slice(0, 8)}…
                </span>
              </div>
              <span className="sat-panel-badge">{DAYS}-day window</span>
            </div>

            {status === 'loading' ? (
              <Spinner label="Fetching polygon from AgroMonitoring…" />
            ) : (
              <LayerPanel
                key={POLYGON_ID}
                plot={plot}
                imageSearchUrl={agroConfig?.baseUrl ? `${agroConfig.baseUrl}/image/search` : 'https://api.agromonitoring.com/agro/1.0/image/search'}
                apiKey={agroConfig?.appId || ''}
                days={DAYS}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

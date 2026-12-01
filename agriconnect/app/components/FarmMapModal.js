'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

// ── Script / CSS loaders ─────────────────────────────────────────────────────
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

// ── Helper: build a custom marker icon ──────────────────────────────────────
function makeCenterIcon(L) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:18px;height:18px;
      background:#1565C0;
      border:3px solid #fff;
      border-radius:50%;
      box-shadow:0 2px 8px rgba(0,0,0,0.5);
    "></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

// ── Main Component ───────────────────────────────────────────────────────────
export default function FarmMapModal({ farm, farmerVillage, farmerDistrict, farmerState, onClose, onSaved }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef   = useRef(null);
  const drawnItemsRef    = useRef(null);

  const [status, setStatus]   = useState('loading'); // loading | ready | error
  const [saving, setSaving]   = useState(false);
  const [locating, setLocating] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [hasBoundary, setHasBoundary] = useState(!!farm.boundary_geojson);
  const [hasCenter,   setHasCenter]   = useState(!!farm.center_geojson);
  const [drawnAreaHa, setDrawnAreaHa] = useState(null);

  // Track drawn layers for save
  const polygonLayerRef = useRef(null);
  const markerLayerRef  = useRef(null);

  // ── Load Leaflet + Leaflet.draw, then init map ──────────────────────────
  useEffect(() => {
    let destroyed = false;

    async function boot() {
      try {
        loadCSS('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
        loadCSS('https://cdnjs.cloudflare.com/ajax/libs/leaflet.draw/1.0.4/leaflet.draw.css');
        await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/leaflet.draw/1.0.4/leaflet.draw.js');

        // Wait until L.Control.Draw is actually ready (in case it was already loading in another component)
        let waitLoops = 0;
        while ((!window.L || !window.L.Control || !window.L.Control.Draw) && waitLoops < 50) {
          await new Promise(r => setTimeout(r, 50));
          waitLoops++;
        }

        if (destroyed || !mapContainerRef.current) return;
        if (!window.L || !window.L.Control || !window.L.Control.Draw) {
          throw new Error('Leaflet Draw failed to initialize within time limit.');
        }

        const L = window.L;

        // ── Decide initial map center ───────────────────────────────────
        let lat = 20.5937, lng = 78.9629, zoom = 5;

        // 1. If farm already has a center, use it
        if (farm.center_geojson) {
          const c = JSON.parse(farm.center_geojson);
          lng = c.coordinates[0];
          lat = c.coordinates[1];
          zoom = 16;
        } else if (farm.boundary_geojson) {
          // 2. Use boundary centroid
          const b = JSON.parse(farm.boundary_geojson);
          const coords = b.coordinates[0];
          lat = coords.reduce((s, c) => s + c[1], 0) / coords.length;
          lng = coords.reduce((s, c) => s + c[0], 0) / coords.length;
          zoom = 15;
        } else {
          // 3. Geocode village / district via Nominatim
          const q = [farm.village || farmerVillage, farm.district || farmerDistrict, farmerState]
            .filter(Boolean).join(', ');
          if (q) {
            try {
              const resp = await fetch(
                `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`,
                { headers: { 'Accept-Language': 'en' } }
              );
              const data = await resp.json();
              if (data.length) {
                lat  = parseFloat(data[0].lat);
                lng  = parseFloat(data[0].lon);
                zoom = 14;
              }
            } catch (_) { /* fall back to India default */ }
          }
        }

        if (destroyed) return;

        // ── Init map ────────────────────────────────────────────────────
        const map = L.map(mapContainerRef.current, { zoomControl: true }).setView([lat, lng], zoom);
        mapInstanceRef.current = map;

        // Tile layers
        const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 20,
        });
        const satLayer = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          { attribution: '© Esri — World Imagery', maxZoom: 20 }
        );
        osmLayer.addTo(map);

        L.control.layers(
          { 'Street Map': osmLayer, 'Satellite': satLayer },
          {},
          { position: 'topright' }
        ).addTo(map);

        // ── Drawn items FeatureGroup ────────────────────────────────────
        const drawnItems = new L.FeatureGroup();
        drawnItemsRef.current = drawnItems;
        map.addLayer(drawnItems);

        // ── Draw controls ───────────────────────────────────────────────
        const drawControl = new L.Control.Draw({
          position: 'topleft',
          draw: {
            polygon: {
              allowIntersection: false,
              showArea: true,
              metric: true,
              shapeOptions: {
                color: '#2E7D32',
                fillColor: '#4CAF50',
                fillOpacity: 0.18,
                weight: 2.5,
              },
              icon: new L.DivIcon({
                iconSize: new L.Point(10, 10),
                className: 'leaflet-div-icon leaflet-editing-icon',
              }),
            },
            marker: {
              title: 'Place center point',
              icon: makeCenterIcon(L),
            },
            polyline: false,
            rectangle: false,
            circle: false,
            circlemarker: false,
          },
          edit: {
            featureGroup: drawnItems,
            remove: true,
          },
        });
        map.addControl(drawControl);

        // ── Pre-load existing geometry ──────────────────────────────────
        if (farm.boundary_geojson) {
          const gj = JSON.parse(farm.boundary_geojson);
          const poly = L.geoJSON(gj, {
            style: { color: '#2E7D32', fillColor: '#4CAF50', fillOpacity: 0.15, weight: 2.5 },
          });
          poly.eachLayer(l => {
            drawnItems.addLayer(l);
            polygonLayerRef.current = l;
          });
          updateArea(L, drawnItems);
        }
        if (farm.center_geojson) {
          const gj  = JSON.parse(farm.center_geojson);
          const mkr = L.marker(
            [gj.coordinates[1], gj.coordinates[0]],
            { icon: makeCenterIcon(L) }
          );
          drawnItems.addLayer(mkr);
          markerLayerRef.current = mkr;
        }

        // ── Draw events ─────────────────────────────────────────────────
        map.on(L.Draw.Event.CREATED, (e) => {
          const { layerType, layer } = e;
          drawnItems.addLayer(layer);

          if (layerType === 'polygon') {
            // Only one polygon at a time — remove old
            if (polygonLayerRef.current && drawnItems.hasLayer(polygonLayerRef.current)) {
              drawnItems.removeLayer(polygonLayerRef.current);
            }
            polygonLayerRef.current = layer;
            setHasBoundary(true);
            updateArea(L, drawnItems);
          }
          if (layerType === 'marker') {
            if (markerLayerRef.current && drawnItems.hasLayer(markerLayerRef.current)) {
              drawnItems.removeLayer(markerLayerRef.current);
            }
            markerLayerRef.current = layer;
            setHasCenter(true);
          }
        });

        map.on(L.Draw.Event.DELETED, () => {
          let hasPoly = false, hasMkr = false;
          drawnItems.eachLayer(l => {
            if (l instanceof L.Polygon) { hasPoly = true; }
            else if (l instanceof L.Marker) { hasMkr = true; }
          });
          setHasBoundary(hasPoly);
          setHasCenter(hasMkr);
          if (!hasPoly) setDrawnAreaHa(null);
          else updateArea(L, drawnItems);
        });

        map.on(L.Draw.Event.EDITED, () => updateArea(L, drawnItems));

        setStatus('ready');
      } catch (err) {
        console.error('Map init failed:', err);
        if (!destroyed) setStatus('error');
      }
    }

    function updateArea(L, drawnItems) {
      drawnItems.eachLayer(l => {
        if (l instanceof L.Polygon) {
          try {
            // Approximate area using Leaflet geometry helper (meters²)
            const latLngs = l.getLatLngs()[0];
            const areaM2  = L.GeometryUtil
              ? L.GeometryUtil.geodesicArea(latLngs)
              : 0;
            setDrawnAreaHa(areaM2 > 0 ? (areaM2 / 10000).toFixed(3) : null);
          } catch (_) {}
        }
      });
    }

    boot();

    return () => {
      destroyed = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Locate Me ────────────────────────────────────────────────────────────
  const handleLocateMe = () => {
    if (!navigator.geolocation || !mapInstanceRef.current) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapInstanceRef.current.setView([pos.coords.latitude, pos.coords.longitude], 17);
        setLocating(false);
      },
      () => {
        alert('Could not get your location. Enable location permissions and try again.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // ── Save ─────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    const L = window.L;
    const drawnItems = drawnItemsRef.current;
    if (!drawnItems) return;

    let centerGeoJSON   = null;
    let boundaryGeoJSON = null;

    drawnItems.eachLayer((layer) => {
      if (layer instanceof L.Polygon) {
        boundaryGeoJSON = JSON.stringify(layer.toGeoJSON().geometry);
      } else if (layer instanceof L.Marker) {
        centerGeoJSON = JSON.stringify(layer.toGeoJSON().geometry);
      }
    });

    if (!centerGeoJSON && !boundaryGeoJSON) {
      setSaveError('Draw at least a center point or boundary polygon before saving.');
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const result = await api.updateFarmGeometry(farm.id, {
        center_geojson:   centerGeoJSON,
        boundary_geojson: boundaryGeoJSON,
      });
      onSaved(result.farm);
    } catch (e) {
      setSaveError(e.message);
      setSaving(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div
      id="farm-map-modal"
      style={{
        position: 'fixed', inset: 0, zIndex: 3000,
        display: 'flex', flexDirection: 'column',
        background: '#0d1117',
      }}
    >
      {/* ── Header ── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '12px',
        padding: '12px 20px',
        background: 'linear-gradient(135deg, #1B5E20 0%, #2E7D32 100%)',
        boxShadow: '0 2px 12px rgba(0,0,0,0.4)',
        flexShrink: 0,
        zIndex: 10,
      }}>
        {/* Title */}
        <div style={{ flex: 1 }}>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="bi bi-map-fill" />
            Draw Farm Boundary
            <span style={{
              background: 'rgba(255,255,255,0.2)', padding: '2px 10px',
              borderRadius: '20px', fontSize: '0.75rem', fontWeight: 500,
            }}>
              {farm.name || 'Unnamed Farm'}
            </span>
          </div>
          <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.75rem', marginTop: '2px' }}>
            Plot boundary is used for satellite NDVI &amp; soil monitoring
          </div>
        </div>

        {/* Status pills */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <span style={{
            padding: '4px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 600,
            background: hasBoundary ? 'rgba(76,175,80,0.3)' : 'rgba(255,255,255,0.1)',
            color: hasBoundary ? '#A5D6A7' : 'rgba(255,255,255,0.5)',
            border: hasBoundary ? '1px solid #81C784' : '1px solid rgba(255,255,255,0.15)',
          }}>
            <i className={`bi bi-${hasBoundary ? 'check-circle-fill' : 'pentagon'} me-1`} />
            {hasBoundary ? 'Boundary set' : 'No boundary'}
          </span>
          <span style={{
            padding: '4px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 600,
            background: hasCenter ? 'rgba(33,150,243,0.3)' : 'rgba(255,255,255,0.1)',
            color: hasCenter ? '#90CAF9' : 'rgba(255,255,255,0.5)',
            border: hasCenter ? '1px solid #64B5F6' : '1px solid rgba(255,255,255,0.15)',
          }}>
            <i className={`bi bi-${hasCenter ? 'check-circle-fill' : 'geo-alt'} me-1`} />
            {hasCenter ? 'Center set' : 'No center'}
          </span>
          {drawnAreaHa && (
            <span style={{
              padding: '4px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 600,
              background: 'rgba(255,193,7,0.2)', color: '#FFD54F',
              border: '1px solid rgba(255,193,7,0.3)',
            }}>
              <i className="bi bi-rulers me-1" />
              ~{drawnAreaHa} ha
            </span>
          )}
        </div>

        {/* Close */}
        <button
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '8px',
            color: '#fff', width: '34px', height: '34px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem',
          }}
          title="Close without saving"
        >×</button>
      </div>

      {/* ── Instructions bar ── */}
      <div style={{
        background: '#161b22', padding: '8px 20px',
        display: 'flex', alignItems: 'center', gap: '20px', flexShrink: 0,
        borderBottom: '1px solid #30363d', fontSize: '0.78rem', color: '#8b949e',
      }}>
        <span>
          <i className="bi bi-pentagon me-1 text-success" />
          Click <strong style={{ color: '#ccc' }}>polygon tool</strong> → click vertices to draw boundary → double-click to close
        </span>
        <span>
          <i className="bi bi-geo-alt-fill me-1" style={{ color: '#64B5F6' }} />
          Click <strong style={{ color: '#ccc' }}>marker tool</strong> → click map center of your plot
        </span>
        <span>
          <i className="bi bi-pencil me-1" style={{ color: '#FFD54F' }} />
          Use <strong style={{ color: '#ccc' }}>edit</strong> toolbar to adjust drawn shapes
        </span>
      </div>

      {/* ── Map container ── */}
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        {/* Loading overlay */}
        {status === 'loading' && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 500,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: '#0d1117', color: '#8b949e', gap: '12px',
          }}>
            <div className="spinner-border text-success" style={{ width: '2.5rem', height: '2.5rem' }} />
            <div>Loading map &amp; locating farm area...</div>
          </div>
        )}
        {status === 'error' && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 500,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: '#0d1117', color: '#f85149', gap: '12px',
          }}>
            <i className="bi bi-exclamation-triangle" style={{ fontSize: '2rem' }} />
            <div>Failed to load map. Check your internet connection.</div>
            <button className="btn btn-outline-danger btn-sm" onClick={() => window.location.reload()}>Retry</button>
          </div>
        )}

        {/* Actual map div — always rendered so ref attaches */}
        <div
          ref={mapContainerRef}
          style={{ width: '100%', height: '100%', visibility: status === 'ready' ? 'visible' : 'hidden' }}
        />

        {/* Locate Me floating button */}
        {status === 'ready' && (
          <button
            id="farm-locate-me-btn"
            onClick={handleLocateMe}
            disabled={locating}
            title="Centre map on my current location"
            style={{
              position: 'absolute', bottom: '100px', right: '12px', zIndex: 1000,
              background: '#fff', border: '2px solid #ccc', borderRadius: '8px',
              width: '36px', height: '36px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
              color: locating ? '#aaa' : '#1565C0', fontSize: '1rem',
            }}
          >
            {locating
              ? <span className="spinner-border spinner-border-sm" />
              : <i className="bi bi-crosshair2" />}
          </button>
        )}
      </div>

      {/* ── Footer ── */}
      <div style={{
        background: '#161b22', borderTop: '1px solid #30363d',
        padding: '12px 20px', flexShrink: 0, zIndex: 10,
        display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap',
      }}>
        {saveError && (
          <div style={{ flex: 1, color: '#f85149', fontSize: '0.82rem' }}>
            <i className="bi bi-exclamation-triangle-fill me-1" />{saveError}
          </div>
        )}
        <div style={{ flex: 1, color: '#8b949e', fontSize: '0.78rem' }}>
          {hasBoundary
            ? '✅ Boundary will be used for satellite NDVI monitoring'
            : '⚠️ Draw the plot boundary using the polygon tool on the left'}
        </div>
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          onClick={onClose}
          style={{ color: '#8b949e', borderColor: '#30363d' }}
        >
          Cancel
        </button>
        <button
          id="farm-map-save-btn"
          type="button"
          className="btn btn-success"
          onClick={handleSave}
          disabled={saving || status !== 'ready'}
        >
          {saving
            ? <><span className="spinner-border spinner-border-sm me-2" />Saving...</>
            : <><i className="bi bi-cloud-upload me-2" />Save Boundary</>}
        </button>
      </div>
    </div>
  );
}

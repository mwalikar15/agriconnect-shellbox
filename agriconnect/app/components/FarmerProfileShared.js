import { useState, useEffect } from 'react';
import { api } from '../lib/api';

// ─── Shared status pill renderer ────────────────────────────────────────────
const STATUS_STYLE = {
  planned:   { bg: '#E3F2FD', color: '#1565C0', border: '#90CAF9' },
  sown:      { bg: '#E8F5E9', color: '#2E7D32', border: '#A5D6A7' },
  harvested: { bg: '#F3E5F5', color: '#6A1B9A', border: '#CE93D8' },
};
export function StatusPill({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.planned;
  return (
    <span style={{
      padding: '2px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 600,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      textTransform: 'capitalize',
    }}>
      {status}
    </span>
  );
}

// ─── Add Farm Modal ──────────────────────────────────────────────────────────
export function AddFarmModal({ farmerId, farmerState, farmerVillage, farmerDistrict, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: '', area_acres: '', village: farmerVillage || '', district: farmerDistrict || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Farm name is required.'); return; }
    setSaving(true); setError('');
    try {
      const result = await api.createFarm({
        farmer_id: farmerId,
        name: form.name.trim(),
        area_acres: form.area_acres ? parseFloat(form.area_acres) : null,
        village:    form.village  || null,
        district:   form.district || null,
        state:      farmerState   || null,
      });
      onSaved(result.farm);
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1050,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        background: 'var(--agri-card-bg, #fff)', borderRadius: '16px',
        boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
        width: '100%', maxWidth: '480px',
        animation: 'fadeSlideIn 0.2s ease',
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px 16px', borderBottom: '1px solid var(--agri-border-light)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.05rem' }}>
              <i className="bi bi-plus-circle-fill text-primary me-2" />
              Add Farm / Plot
            </h5>
            <div style={{ fontSize: '0.78rem', color: 'var(--agri-text-muted)', marginTop: '2px' }}>
              Register a land parcel — you can add crops to it after
            </div>
          </div>
          <button onClick={onClose}
            style={{ background: 'none', border: 'none', fontSize: '1.3rem', cursor: 'pointer', color: 'var(--agri-text-muted)', lineHeight: 1 }}
          >×</button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
          {error && (
            <div className="alert alert-danger py-2 mb-3" style={{ fontSize: '0.85rem' }}>
              <i className="bi bi-exclamation-triangle-fill me-2" />{error}
            </div>
          )}

          <div className="mb-3">
            <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>
              Farm / Plot Name <span className="text-danger">*</span>
            </label>
            <input
              id="add-farm-name"
              type="text"
              className="form-control"
              placeholder="e.g. North Field, Home Plot, Survey #42"
              value={form.name}
              onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
              autoFocus
            />
            <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', marginTop: '4px' }}>
              Use a descriptive name you'll recognise — you can have multiple farms
            </div>
          </div>

          <div className="row g-3 mb-3">
            <div className="col-sm-6">
              <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>Area (acres)</label>
              <input
                id="add-farm-area"
                type="number"
                className="form-control"
                placeholder="e.g. 2.5"
                step="0.1" min="0"
                value={form.area_acres}
                onChange={e => setForm(p => ({ ...p, area_acres: e.target.value }))}
              />
            </div>
            <div className="col-sm-6">
              <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>Village</label>
              <input
                type="text" className="form-control" placeholder="Village name"
                value={form.village}
                onChange={e => setForm(p => ({ ...p, village: e.target.value }))}
              />
            </div>
            <div className="col-12">
              <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>District</label>
              <input
                type="text" className="form-control" placeholder="District name"
                value={form.district}
                onChange={e => setForm(p => ({ ...p, district: e.target.value }))}
              />
            </div>
          </div>

          <div className="alert py-2 mb-4" style={{
            background: '#E8F5E9', border: '1px solid #A5D6A7', borderRadius: '8px',
            fontSize: '0.8rem', color: '#2E7D32',
          }}>
            <i className="bi bi-info-circle me-2" />
            After adding the farm, you can draw its geo-boundary on a map and assign crops to it.
          </div>

          <div className="d-flex gap-3">
            <button type="submit" id="add-farm-save-btn" className="btn btn-primary flex-grow-1" disabled={saving}>
              {saving
                ? <><span className="spinner-border spinner-border-sm me-2" />Saving...</>
                : <><i className="bi bi-check-lg me-2" />Add Farm</>}
            </button>
            <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Assign Crop to Farm Modal ───────────────────────────────────────────────
export function AssignCropModal({ farmerId, farm, onClose, onSaved }) {
  const [crops,   setCrops]   = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    crop_id: '', season_id: '', area_acres: farm.area_acres || '', sowing_date: '', status: 'planned',
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  useEffect(() => {
    Promise.all([
      api.getCrops().catch(() => ({ crops: [] })),
      api.getSeasons().catch(() => ({ seasons: [] })),
    ]).then(([c, s]) => {
      setCrops(c.crops || []);
      setSeasons(s.seasons || []);
    }).finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.crop_id || !form.season_id) { setError('Crop and Season are required.'); return; }
    setSaving(true); setError('');
    try {
      await api.createFarmerCropSeason({
        farmer_id:   farmerId,
        crop_id:     form.crop_id,
        season_id:   form.season_id,
        farm_id:     farm.id,
        area_acres:  form.area_acres  ? parseFloat(form.area_acres)  : null,
        sowing_date: form.sowing_date || null,
        status:      form.status,
      });
      onSaved();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1050,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        background: 'var(--agri-card-bg, #fff)', borderRadius: '16px',
        boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
        width: '100%', maxWidth: '520px',
        maxHeight: '90vh', overflowY: 'auto',
        animation: 'fadeSlideIn 0.2s ease',
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px 16px', borderBottom: '1px solid var(--agri-border-light)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.05rem' }}>
              <i className="bi bi-tree-fill text-success me-2" />
              Assign Crop to Plot
            </h5>
            <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                padding: '3px 10px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 600,
                background: '#E3F2FD', color: '#1565C0', border: '1px solid #90CAF9',
              }}>
                <i className="bi bi-geo-alt-fill me-1" />
                {farm.name || 'Unnamed Farm'}
                {farm.area_acres && ` — ${farm.area_acres} acres`}
              </div>
            </div>
          </div>
          <button onClick={onClose}
            style={{ background: 'none', border: 'none', fontSize: '1.3rem', cursor: 'pointer', color: 'var(--agri-text-muted)', lineHeight: 1 }}
          >×</button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--agri-text-muted)' }}>
              <div className="spinner-border spinner-border-sm me-2" />Loading options...
            </div>
          ) : (
            <>
              {error && (
                <div className="alert alert-danger py-2 mb-3" style={{ fontSize: '0.85rem' }}>
                  <i className="bi bi-exclamation-triangle-fill me-2" />{error}
                </div>
              )}

              {/* Crop + Season */}
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>
                    Crop <span className="text-danger">*</span>
                  </label>
                  <select
                    id="assign-crop-select"
                    className="form-select"
                    value={form.crop_id}
                    onChange={e => setForm(p => ({ ...p, crop_id: e.target.value }))}
                    required
                  >
                    <option value="">Select crop...</option>
                    {crops.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.variety ? ` (${c.variety})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-sm-6">
                  <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>
                    Season <span className="text-danger">*</span>
                  </label>
                  <select
                    id="assign-season-select"
                    className="form-select"
                    value={form.season_id}
                    onChange={e => setForm(p => ({ ...p, season_id: e.target.value }))}
                    required
                  >
                    <option value="">Select season...</option>
                    {seasons.map(s => (
                      <option key={s.id} value={s.id}>{s.name} {s.year}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Area + Sowing Date */}
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>
                    Area under crop (acres)
                  </label>
                  <input
                    id="assign-area-input"
                    type="number" className="form-control"
                    placeholder={`Max: ${farm.area_acres || '?'} acres`}
                    step="0.1" min="0"
                    value={form.area_acres}
                    onChange={e => setForm(p => ({ ...p, area_acres: e.target.value }))}
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>Sowing Date</label>
                  <input
                    id="assign-sowing-date"
                    type="date" className="form-control"
                    value={form.sowing_date}
                    onChange={e => setForm(p => ({ ...p, sowing_date: e.target.value }))}
                  />
                </div>
              </div>

              {/* Status */}
              <div className="mb-4">
                <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>Crop Status</label>
                <div className="d-flex gap-2 flex-wrap">
                  {[
                    { key: 'planned',   icon: 'bi-clock',        label: 'Planned' },
                    { key: 'sown',      icon: 'bi-tree',         label: 'Sown' },
                    { key: 'harvested', icon: 'bi-check2-circle', label: 'Harvested' },
                  ].map(({ key, icon, label }) => {
                    const active = form.status === key;
                    const s = STATUS_STYLE[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setForm(p => ({ ...p, status: key }))}
                        style={{
                          padding: '6px 18px', borderRadius: '20px', cursor: 'pointer',
                          fontSize: '0.82rem', fontWeight: 600,
                          border: active ? `2px solid ${s.color}` : '2px solid var(--agri-border-light)',
                          background: active ? s.bg : 'var(--agri-bg)',
                          color: active ? s.color : 'var(--agri-text-muted)',
                          transition: 'all 0.15s',
                        }}
                      >
                        <i className={`bi ${icon} me-1`} />{label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="d-flex gap-3">
                <button
                  type="submit"
                  id="assign-crop-save-btn"
                  className="btn btn-success flex-grow-1"
                  disabled={saving}
                >
                  {saving
                    ? <><span className="spinner-border spinner-border-sm me-2" />Assigning...</>
                    : <><i className="bi bi-link-45deg me-2" />Assign Crop to this Plot</>}
                </button>
                <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cancel</button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}

// ─── Single Farm Card (with its crops nested inside) ─────────────────────────
export function FarmCard({ farm, cropSeasons, onSetBoundary, onAssignCrop, onUnlink, deletingId, onDeleteFarm, deletingFarmId }) {
  const [expanded, setExpanded] = useState(true);

  // Group crop seasons by season label
  const bySeasonKey = {};
  cropSeasons.forEach(cs => {
    const key = `${cs.season_name} ${cs.season_year}`;
    if (!bySeasonKey[key]) bySeasonKey[key] = [];
    bySeasonKey[key].push(cs);
  });
  const seasonGroups = Object.entries(bySeasonKey);

  return (
    <div style={{
      borderRadius: '14px',
      border: '1px solid var(--agri-border-light)',
      background: 'var(--agri-card-bg, #fff)',
      overflow: 'hidden',
      boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    }}>
      {/* Farm header row */}
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: '12px',
          padding: '14px 18px',
          background: farm.boundary_geojson
            ? 'linear-gradient(135deg, #E8F5E9 0%, #F1F8E9 100%)'
            : 'linear-gradient(135deg, #FFF8E1 0%, #FFF3E0 100%)',
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(v => !v)}
      >
        {/* Plot icon */}
        <div style={{
          width: '44px', height: '44px', borderRadius: '12px', flexShrink: 0,
          background: farm.boundary_geojson ? '#C8E6C9' : '#FFE0B2',
          color: farm.boundary_geojson ? '#2E7D32' : '#E65100',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem',
        }}>
          <i className={`bi bi-${farm.boundary_geojson ? 'pentagon-fill' : 'pentagon'}`} />
        </div>

        {/* Name + meta */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="fw-bold" style={{ fontSize: '0.95rem' }}>
            {farm.name || 'Unnamed Farm'}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', marginTop: '1px' }}>
            {[
              farm.area_acres && `${farm.area_acres} acres`,
              farm.village,
              farm.district,
            ].filter(Boolean).join(' · ')}
            {cropSeasons.length > 0 && (
              <span style={{ marginLeft: '6px', color: '#2E7D32', fontWeight: 600 }}>
                · {cropSeasons.length} crop{cropSeasons.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Badges + actions */}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }} onClick={e => e.stopPropagation()}>
          {/* Boundary badge */}
          {farm.boundary_geojson ? (
            <span style={{
              padding: '3px 8px', borderRadius: '20px', fontSize: '0.7rem', fontWeight: 600,
              background: '#E8F5E9', color: '#2E7D32', border: '1px solid #A5D6A7',
            }}>
              <i className="bi bi-check-circle-fill me-1" />Boundary
            </span>
          ) : (
            <span style={{
              padding: '3px 8px', borderRadius: '20px', fontSize: '0.7rem', fontWeight: 600,
              background: '#FFF3E0', color: '#E65100', border: '1px solid #FFCC80',
            }}>
              <i className="bi bi-exclamation-circle me-1" />No boundary
            </span>
          )}

          {/* Set/Edit boundary button */}
          <button
            id={`set-boundary-btn-${farm.id}`}
            className="btn btn-sm"
            onClick={() => onSetBoundary(farm)}
            style={{
              background: farm.boundary_geojson ? '#fff' : 'var(--agri-primary)',
              color: farm.boundary_geojson ? 'var(--agri-primary)' : '#fff',
              border: '1px solid var(--agri-primary)',
              fontSize: '0.75rem', padding: '4px 10px',
            }}
            title="Draw plot boundary on map"
          >
            <i className="bi bi-map me-1" />
            {farm.boundary_geojson ? 'Edit Map' : 'Draw Boundary'}
          </button>

          {/* Assign crop button */}
          <button
            id={`assign-crop-btn-${farm.id}`}
            className="btn btn-success btn-sm"
            onClick={() => onAssignCrop(farm)}
            style={{ fontSize: '0.75rem', padding: '4px 10px' }}
            title="Assign a crop to this plot"
          >
            <i className="bi bi-plus me-1" />Add Crop
          </button>

          {/* Delete farm button */}
          <button
            className="btn btn-outline-danger btn-sm"
            onClick={(e) => { e.stopPropagation(); onDeleteFarm(farm.id); }}
            disabled={deletingFarmId === farm.id}
            style={{ fontSize: '0.75rem', padding: '4px 8px', marginLeft: '4px' }}
            title="Delete this plot"
          >
            {deletingFarmId === farm.id ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-trash" />}
          </button>

          {/* Expand chevron */}
          <i
            className={`bi bi-chevron-${expanded ? 'up' : 'down'}`}
            style={{ color: 'var(--agri-text-muted)', fontSize: '0.8rem', marginLeft: '4px', cursor: 'pointer' }}
            onClick={() => setExpanded(v => !v)}
          />
        </div>
      </div>

      {/* Crop list (collapsible) */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--agri-border-light)' }}>
          {cropSeasons.length === 0 ? (
            <div style={{
              padding: '20px 20px', display: 'flex', alignItems: 'center', gap: '12px',
              color: 'var(--agri-text-muted)', fontSize: '0.85rem',
            }}>
              <div style={{
                width: '36px', height: '36px', borderRadius: '8px',
                background: 'var(--agri-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.1rem', flexShrink: 0,
              }}>🌱</div>
              <div>
                <div style={{ fontWeight: 500, color: 'var(--agri-text-secondary)' }}>No crops assigned yet</div>
                <div style={{ fontSize: '0.78rem', marginTop: '2px' }}>
                  Click <strong>Add Crop</strong> to record what is grown on this plot this season
                </div>
              </div>
            </div>
          ) : (
            <div>
              {seasonGroups.map(([seasonLabel, entries]) => (
                <div key={seasonLabel}>
                  {/* Season divider */}
                  <div style={{
                    padding: '6px 18px', background: 'var(--agri-bg)',
                    borderBottom: '1px solid var(--agri-border-light)',
                    fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase',
                    letterSpacing: '0.04em', color: 'var(--agri-text-muted)',
                    display: 'flex', alignItems: 'center', gap: '6px',
                  }}>
                    <i className="bi bi-calendar3" />
                    {seasonLabel}
                  </div>
                  {entries.map((cs, idx) => (
                    <div
                      key={cs.id}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '12px',
                        padding: '12px 18px',
                        borderBottom: idx < entries.length - 1 ? '1px solid var(--agri-border-light)' : 'none',
                        background: '#fff',
                      }}
                    >
                      {/* Crop icon */}
                      <div style={{
                        width: '38px', height: '38px', borderRadius: '10px', flexShrink: 0,
                        background: 'var(--agri-primary-bg)', color: 'var(--agri-primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem',
                      }}>🌾</div>

                      {/* Crop details */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="fw-semibold" style={{ fontSize: '0.88rem' }}>
                          {cs.crop_name}
                          {cs.variety && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', fontWeight: 400, marginLeft: '6px' }}>
                              ({cs.variety})
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '2px' }}>
                          {cs.area_acres && <span><i className="bi bi-rulers me-1" />{cs.area_acres} acres</span>}
                          {cs.sowing_date && (
                            <span>
                              <i className="bi bi-calendar me-1" />
                              Sown {new Date(cs.sowing_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                            </span>
                          )}
                          {cs.scientific_name && (
                            <span style={{ fontStyle: 'italic' }}>{cs.scientific_name}</span>
                          )}
                        </div>
                      </div>

                      {/* Status + actions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <StatusPill status={cs.status} />
                        <button
                          className="btn btn-link p-0"
                          title="Remove crop from this plot"
                          onClick={() => onUnlink(cs.id)}
                          disabled={deletingId === cs.id}
                          style={{ color: 'var(--agri-danger)', fontSize: '0.85rem', lineHeight: 1 }}
                        >
                          {deletingId === cs.id
                            ? <span className="spinner-border spinner-border-sm" />
                            : <i className="bi bi-trash3" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


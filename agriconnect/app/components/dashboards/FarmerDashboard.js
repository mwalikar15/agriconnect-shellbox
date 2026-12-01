'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useAuth } from '../../lib/AuthContext';
import { api } from '../../lib/api';
import CompletenessRing from '../CompletenessRing';
import WeatherWidget from '../WeatherWidget';
import { StatusPill, AddFarmModal, AssignCropModal, FarmCard } from '../FarmerProfileShared';
import AlertsWeatherDashboard from './AlertsWeatherDashboard';
import { withBase } from '../../lib/basePath';

// Leaflet uses browser APIs — load only on client
const FarmMapModal = dynamic(() => import('../FarmMapModal'), { ssr: false });
const FarmerOverviewMap = dynamic(() => import('./FarmerOverviewMap'), { ssr: false });

function StatCard({ value, label, icon, color, change }) {
  return (
    <div className={`stat-card ${color} animate-fade-in h-100`}>
      <div className="d-flex justify-content-between align-items-start mb-3">
        <div className={`stat-icon ${color}`} style={{ width: '48px', height: '48px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
          <i className={`bi ${icon}`}></i>
        </div>
        {change && <span className="stat-change up"><i className="bi bi-arrow-up-short"></i>{change}</span>}
      </div>
      <div className="stat-value" style={{ fontSize: '1.8rem', fontWeight: 800 }}>{value}</div>
      <div className="stat-label" style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.8 }}>{label}</div>
    </div>
  );
}

function FarmOverviewCard({ farm, cropSeasons }) {
  const [popData, setPopData] = useState({});

  useEffect(() => {
    const fetchPop = async () => {
      const dataMap = {};
      for (const cs of cropSeasons) {
        if (!cs.sowing_date) continue;
        try {
          const res = await fetch(withBase(`/api/agro/today/${cs.crop_name.toLowerCase()}?sowing_date=${cs.sowing_date.split('T')[0]}`));
          if (res.ok) {
            const data = await res.json();
            dataMap[cs.id] = data;
          }
        } catch (e) {
          console.error(e);
        }
      }
      setPopData(dataMap);
    };
    if (cropSeasons.length > 0) {
      fetchPop();
    }
  }, [cropSeasons]);

  return (
    <div className="mb-3 bg-transparent">
      <div className="p-3">
        <div className="d-flex align-items-center gap-3 mb-2">
          <div>
            <i className="bi bi-pentagon-fill" />
          </div>
          <div>
            <h6 className="mb-0 fw-bold text-dark">{farm.name || 'Unnamed Field'}</h6>
            <div style={{ fontSize: '0.8rem', color: '#6C757D' }}>
              {farm.area_acres ? `${farm.area_acres} acres · ` : ''}{farm.village} · {farm.district} · <span className="text-success fw-semibold">{cropSeasons.length} crop{cropSeasons.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>

        {cropSeasons.map(cs => (
          <div key={cs.id} className="mt-3">
            <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#8898AA', textTransform: 'uppercase', marginBottom: '8px' }}>
              <i className="bi bi-calendar3 me-2" />{cs.season_name} {cs.season_year}
            </div>
            <div className="p-3" style={{ background: '#FFF', borderRadius: '10px', border: '1px solid #E9ECEF' }}>
              <div className="d-flex align-items-center gap-3">
                <div style={{ width: '32px', height: '32px', background: '#F1F8E9', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
                  🌾
                </div>
                <div>
                  <div className="fw-bold" style={{ fontSize: '0.9rem', color: '#212529' }}>{cs.crop_name}</div>
                  <div style={{ fontSize: '0.8rem', color: '#6C757D' }}>
                    <i className="bi bi-rulers me-1" />{cs.area_acres || farm.area_acres} acres
                    {cs.sowing_date && <span className="ms-3"><i className="bi bi-calendar-event me-1" />Sown {new Date(cs.sowing_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>}
                  </div>
                </div>
              </div>

              {popData[cs.id] && popData[cs.id].items && popData[cs.id].items.length > 0 && (
                <div className="mt-3 pt-3" style={{ borderTop: '1px dashed #DEE2E6' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#2E7D32', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Today's Activity (DAS {popData[cs.id].das} - {popData[cs.id].current_stage})
                  </div>
                  {popData[cs.id].items.map((item, idx) => (
                    <div key={idx} className="mb-2 p-3 rounded" style={{ background: '#F8F9FA', borderLeft: '3px solid #4CAF50' }}>
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '0.85rem' }}>{item.stage_icon} {item.activity}</div>
                      <div style={{ fontSize: '0.8rem', color: '#495057' }}>{item.description}</div>
                    </div>
                  ))}
                  <div className="text-end mt-2">
                    <Link href="/agronomy" className="text-success text-decoration-none" style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>
                      View Full POP Schedule <i className="bi bi-arrow-right ms-1" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function FarmerDashboard() {
  const { user } = useAuth();
  // Handle stale sessions where farmer_id might be 1 instead of a UUID, and provide a valid UUID fallback
  const farmerId = (user?.farmer_id === 1 || user?.farmer_id === '1')
    ? '84dfb9b5-f863-4062-a23a-b1e50840f129'
    : (user?.farmer_id || '84dfb9b5-f863-4062-a23a-b1e50840f129');

  const [farmer, setFarmer] = useState(null);
  const [cropSeasons, setCropSeasons] = useState([]);
  const [farms, setFarms] = useState([]);
  const [produce, setProduce] = useState([]);
  const [landRecords, setLandRecords] = useState([]);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  // Modal state
  const [showAddFarmModal, setShowAddFarmModal] = useState(false);
  const [assignFarm, setAssignFarm] = useState(null); // farm to assign crop to
  const [mapFarm, setMapFarm] = useState(null); // farm for boundary map
  const [deletingId, setDeletingId] = useState(null);
  const [deletingFarmId, setDeletingFarmId] = useState(null);

  const [resolvedFarmerId, setResolvedFarmerId] = useState(farmerId);

  // ── Data loading ────────────────────────────────────────────────────────
  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      let data = null;
      let targetId = farmerId;

      if (targetId) {
        data = await api.getFarmer(targetId).catch(() => null);
      }

      if (!data?.farmer) {
        const farmersList = await api.getFarmers({ limit: 1 }).catch(() => ({ farmers: [] }));
        if (farmersList?.farmers && farmersList.farmers.length > 0) {
          targetId = farmersList.farmers[0].id;
          data = await api.getFarmer(targetId).catch(() => null);
        }
      }

      if (data?.farmer) {
        setFarmer(data.farmer);
        setResolvedFarmerId(data.farmer.id);
        setCropSeasons(data.crop_seasons || []);
        setProduce(data.produce || []);

        const activeId = data.farmer.id;
        const [landData, weatherData] = await Promise.all([
          api.getLandRecords(activeId).catch(() => ({ land_records: [] })),
          api.getWeather(activeId).catch(() => null),
        ]);
        setLandRecords(landData?.land_records || []);
        setWeather(weatherData?.weather || null);
      } else {
        setFarmer(null);
      }
    } catch (_) {
      setFarmer(null);
    } finally {
      setLoading(false);
    }
  }, [farmerId]);

  const loadFarms = useCallback(async () => {
    const activeId = resolvedFarmerId || farmerId;
    if (!activeId) return;
    try {
      const data = await api.getFarms(activeId);
      setFarms(data.farms || []);
    } catch (_) {}
  }, [farmerId, resolvedFarmerId]);

  const reloadCropSeasons = useCallback(async () => {
    const activeId = resolvedFarmerId || farmerId;
    if (!activeId) return;
    try {
      const data = await api.getFarmerCropSeasons(activeId);
      setCropSeasons(data.crop_seasons || []);
    } catch (_) {}
  }, [farmerId, resolvedFarmerId]);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { loadFarms(); }, [loadFarms]);

  const handleUnlink = async (id) => {
    if (!confirm('Remove this crop from the plot?')) return;
    setDeletingId(id);
    try {
      await api.deleteFarmerCropSeason(id);
      setCropSeasons(prev => prev.filter(cs => cs.id !== id));
    } catch (e) { alert('Failed to remove: ' + e.message); }
    finally { setDeletingId(null); }
  };

  const handleDeleteFarm = async (id) => {
    if (!confirm('Are you sure you want to delete this farm/plot?')) return;
    setDeletingFarmId(id);
    try {
      await api.deleteFarm(id);
      setFarms(prev => prev.filter(f => f.id !== id));
      setCropSeasons(prev => prev.map(cs => cs.farm_id === id ? { ...cs, farm_id: null } : cs));
    } catch (e) { alert('Failed to delete farm: ' + e.message); }
    finally { setDeletingFarmId(null); }
  };

  if (loading) {
    return (
      <div className="empty-state" style={{ minHeight: '60vh' }}>
        <div className="spinner-border text-primary" style={{ width: '2.5rem', height: '2.5rem' }} />
        <div style={{ marginTop: '16px', fontSize: '0.95rem' }}>Loading your farm data...</div>
      </div>
    );
  }

  if (!farmer) {
    return (
      <div className="empty-state" style={{ minHeight: '50vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <i className="bi bi-person-x" />
        <div style={{ fontSize: '1.1rem', fontWeight: 600 }}>Farmer profile not found</div>
      </div>
    );
  }

  // Partition crop seasons
  const csUnassigned = cropSeasons.filter(cs => !cs.farm_id);
  const currentCrops = cropSeasons.filter(cs => cs.season_name === 'Kharif' && cs.season_year >= 2026);

  const tabs = [
    { key: 'overview', label: 'Overview', icon: 'bi-person' },
    { key: 'crops', label: 'Manage Farms', icon: 'bi-tree' },
    { key: 'produce', label: 'Produce', icon: 'bi-box-seam' },
    { key: 'land', label: 'Land Records', icon: 'bi-map' },
  ];

  return (
    <div className="container-fluid py-2">
      {/* ── Modals ── */}
      {showAddFarmModal && (
        <AddFarmModal
          farmerId={farmerId}
          farmerState={farmer.state}
          farmerVillage={farmer.village}
          farmerDistrict={farmer.district}
          onClose={() => setShowAddFarmModal(false)}
          onSaved={(newFarm) => {
            setFarms(prev => [newFarm, ...prev]);
            setShowAddFarmModal(false);
          }}
        />
      )}
      {assignFarm && (
        <AssignCropModal
          farmerId={farmerId}
          farm={assignFarm}
          onClose={() => setAssignFarm(null)}
          onSaved={() => {
            setAssignFarm(null);
            reloadCropSeasons();
          }}
        />
      )}
      {mapFarm && (
        <FarmMapModal
          farm={mapFarm}
          farmerVillage={farmer.village}
          farmerDistrict={farmer.district}
          farmerState={farmer.state}
          onClose={() => setMapFarm(null)}
          onSaved={(updatedFarm) => {
            setFarms(prev => prev.map(f => f.id === updatedFarm.id ? updatedFarm : f));
            setMapFarm(null);
          }}
        />
      )}

      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
        <div>
          <h1 className="page-title" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '2.4rem' }}>
            My Farm Dashboard
          </h1>
          <p className="page-subtitle">Track your crop seasons, produce, and local weather.</p>
        </div>
      </div>

      {/* ── Profile Hero ── */}
      <div className="profile-hero mb-4">
        <div className="d-flex align-items-center gap-4 flex-wrap">
          <div className="profile-avatar">{farmer.name.charAt(0)}</div>
          <div style={{ flex: 1 }}>
            <h2 className="profile-name">{farmer.name}</h2>
            <div className="profile-meta d-flex gap-3 flex-wrap mt-1">
              <span><i className="bi bi-telephone me-1" />{farmer.phone}</span>
              {farmer.village && <span><i className="bi bi-geo-alt me-1" />{farmer.village}, {farmer.district}</span>}
              {farmer.state && <span><i className="bi bi-map me-1" />{farmer.state}</span>}
            </div>
            {farmer.fpo_name && (
              <div className="mt-2">
                <span style={{ color: '#fff', fontSize: '0.85rem', background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: '6px' }}>
                  <i className="bi bi-building me-1" />{farmer.fpo_name}
                </span>
              </div>
            )}
          </div>
          <div className="text-center">
            <CompletenessRing value={farmer.completeness || 0} size={72} />
            <div style={{ fontSize: '0.72rem', opacity: 0.8, marginTop: '4px' }}>Profile Score</div>
          </div>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="nav-tabs-agri mb-4">
        {tabs.map(tab => (
          <div
            key={tab.key}
            className={`nav-tab-item ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <i className={`bi ${tab.icon} me-2`} />{tab.label}
            {tab.key === 'crops' && (
              <span className="badge bg-success ms-1" style={{ fontSize: '0.65rem' }}>
                {farms.length}F · {cropSeasons.length}C
              </span>
            )}
            {tab.key === 'land' && landRecords.length > 0 && (
              <span className="badge bg-primary ms-1" style={{ fontSize: '0.65rem' }}>{landRecords.length}</span>
            )}
          </div>
        ))}
      </div>

      {/* ══ TAB: OVERVIEW ══ */}
      {activeTab === 'overview' && (
        <div className="animate-fade-in">
          <div className="row align-items-stretch">
            <div className="col-lg-6 col-md-6 mb-4">
              <FarmerOverviewMap farms={farms} farmer={farmer} />
            </div>
            <div className="col-lg-6 col-md-6 mb-4">
              <div className="card d-flex flex-column h-100">
                {/* <h5 className="fw-bold mb-3" style={{ fontSize: '1.1rem', flexShrink: 0 }}>Farm Plot Details & Activities</h5> */}
                <div style={{ flexGrow: 1, overflowY: 'auto', paddingRight: '4px' }}>
                  {farms.length > 0 ? farms.map(farm => (
                    <FarmOverviewCard
                      key={farm.id}
                      farm={farm}
                      cropSeasons={cropSeasons.filter(cs => cs.farm_id === farm.id)}
                    />
                  )) : (
                    <div className="text-muted p-3 bg-light rounded text-center">
                      <i className="bi bi-info-circle mb-2 d-block" style={{ fontSize: '1.5rem' }}></i>
                      No farm plots found. Go to "Manage Farms" to add one.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          <AlertsWeatherDashboard farms={farms} cropSeasons={cropSeasons} />
        </div>
      )}

      {/* ══ TAB: MANAGE FARMS ══ */}
      {activeTab === 'crops' && (
        <div className="animate-fade-in">
          <div className="d-flex justify-content-between align-items-center mb-4">
            <div>
              <h5 className="fw-bold mb-0" style={{ fontSize: '1.05rem' }}>
                <i className="bi bi-geo-alt-fill text-primary me-2" />Farm Plots &amp; Crops
              </h5>
              <div style={{ fontSize: '0.8rem', color: 'var(--agri-text-muted)', marginTop: '2px' }}>
                {farms.length} plot{farms.length !== 1 ? 's' : ''} · {cropSeasons.length} crop assignment{cropSeasons.length !== 1 ? 's' : ''}
              </div>
            </div>
            <button
              className="btn btn-primary"
              onClick={() => setShowAddFarmModal(true)}
            >
              <i className="bi bi-plus-circle me-2" />Add Farm / Plot
            </button>
          </div>

          {farms.length === 0 && (
            <div style={{
              borderRadius: '16px', border: '2px dashed var(--agri-border-light)',
              padding: '48px 32px', textAlign: 'center',
              background: 'linear-gradient(135deg, #F8F9FA 0%, #FFFFFF 100%)',
            }}>
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}>🌾</div>
              <h5 className="fw-bold mb-2">Start by adding a Farm / Plot</h5>
              <p style={{ color: 'var(--agri-text-muted)', maxWidth: '400px', margin: '0 auto 20px', fontSize: '0.9rem' }}>
                Each farmer can have multiple land parcels. Add a farm first, then assign crops
                and draw its geo-boundary for satellite NDVI monitoring.
              </p>
              <div className="d-flex justify-content-center gap-3 flex-wrap mb-4">
                {[
                  { step: '1', label: 'Add Farm Plot', icon: 'bi-plus-circle', color: '#1565C0' },
                  { step: '2', label: 'Draw Boundary', icon: 'bi-map', color: '#2E7D32' },
                  { step: '3', label: 'Assign Crops', icon: 'bi-tree', color: '#7B1FA2' },
                ].map(({ step, label, icon, color }) => (
                  <div key={step} style={{
                    padding: '16px 20px', borderRadius: '12px', background: '#fff',
                    border: '1px solid var(--agri-border-light)', textAlign: 'center', minWidth: '120px',
                  }}>
                    <i className={`bi ${icon}`} style={{ fontSize: '1.5rem', color }} />
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--agri-text-muted)', marginTop: '6px', textTransform: 'uppercase' }}>Step {step}</div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{label}</div>
                  </div>
                ))}
              </div>
              <button className="btn btn-primary btn-lg" onClick={() => setShowAddFarmModal(true)}>
                <i className="bi bi-plus-circle me-2" />Add First Farm
              </button>
            </div>
          )}

          {farms.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {farms.map(farm => (
                <FarmCard
                  key={farm.id}
                  farm={farm}
                  cropSeasons={cropSeasons.filter(cs => cs.farm_id === farm.id)}
                  onSetBoundary={setMapFarm}
                  onAssignCrop={setAssignFarm}
                  onUnlink={handleUnlink}
                  deletingId={deletingId}
                  onDeleteFarm={handleDeleteFarm}
                  deletingFarmId={deletingFarmId}
                />
              ))}

              {csUnassigned.length > 0 && (
                <div style={{
                  borderRadius: '14px', border: '1px dashed var(--agri-border-light)',
                  background: 'var(--agri-bg)', overflow: 'hidden',
                }}>
                  <div style={{
                    padding: '12px 18px', background: '#F8F9FA',
                    borderBottom: '1px solid var(--agri-border-light)',
                    display: 'flex', alignItems: 'center', gap: '8px',
                  }}>
                    <i className="bi bi-question-circle text-warning" />
                    <span className="fw-semibold" style={{ fontSize: '0.88rem' }}>Unassigned Crops</span>
                    <span className="badge bg-warning text-dark ms-1" style={{ fontSize: '0.65rem' }}>{csUnassigned.length}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', marginLeft: '4px' }}>
                      — not linked to any farm plot
                    </span>
                  </div>
                  {csUnassigned.map((cs, idx) => (
                    <div key={cs.id} style={{
                      display: 'flex', alignItems: 'center', gap: '12px',
                      padding: '12px 18px',
                      borderBottom: idx < csUnassigned.length - 1 ? '1px solid var(--agri-border-light)' : 'none',
                    }}>
                      <div style={{
                        width: '36px', height: '36px', borderRadius: '8px', flexShrink: 0,
                        background: 'var(--agri-primary-bg)', color: 'var(--agri-primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem',
                      }}>🌾</div>
                      <div style={{ flex: 1 }}>
                        <div className="fw-semibold" style={{ fontSize: '0.85rem' }}>{cs.crop_name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>
                          {cs.season_name} {cs.season_year}
                          {cs.area_acres && ` · ${cs.area_acres} acres`}
                        </div>
                      </div>
                      <StatusPill status={cs.status} />
                      <button
                        className="btn btn-link p-0"
                        onClick={() => handleUnlink(cs.id)}
                        disabled={deletingId === cs.id}
                        style={{ color: 'var(--agri-danger)', fontSize: '0.85rem', lineHeight: 1 }}
                        title="Remove"
                      >
                        {deletingId === cs.id ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-trash3" />}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: PRODUCE ══ */}
      {activeTab === 'produce' && (
        <div className="animate-fade-in">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">Produce Records</h5>
            <Link href="/produce" className="btn btn-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
              <i className="bi bi-plus-lg"></i> Add Produce
            </Link>
          </div>
          <div className="card">
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Crop</th><th>Season</th><th>Quantity</th><th>Grade</th>
                    <th>Harvested</th><th>Available From</th><th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {produce.length > 0 ? produce.map(pr => (
                    <tr key={pr.id}>
                      <td><span className="badge-crop">{pr.crop_name}</span></td>
                      <td>{pr.season_name && <span className="badge-season">{pr.season_name} {pr.season_year}</span>}</td>
                      <td className="fw-semibold">{pr.quantity} {pr.unit}</td>
                      <td>{pr.quality_grade ? <span className={`badge-grade ${pr.quality_grade}`}>{pr.quality_grade}</span> : '—'}</td>
                      <td style={{ fontSize: '0.85rem' }}>{pr.harvested_on ? new Date(pr.harvested_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '—'}</td>
                      <td style={{ fontSize: '0.85rem' }}>{pr.available_from ? new Date(pr.available_from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '—'}</td>
                      <td>
                        <span className="badge" style={{ background: pr.source === 'farmer' ? 'var(--agri-primary-bg)' : '#E3F2FD', color: pr.source === 'farmer' ? 'var(--agri-primary)' : 'var(--agri-info)', fontSize: '0.72rem' }}>
                          {pr.source === 'farmer' ? 'Self' : 'FPO Bulk'}
                        </span>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={7}><div className="empty-state py-4"><i className="bi bi-box-seam" style={{ fontSize: '2rem' }} /><div>No produce records</div></div></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══ TAB: LAND RECORDS ══ */}
      {activeTab === 'land' && (
        <div className="animate-fade-in">
          {landRecords.length > 0 ? (
            <div className="row g-4">
              {landRecords.map(rtc => (
                <div key={rtc.id} className="col-12">
                  <div className="card" style={{ borderTop: '4px solid #1976D2' }}>
                    <div className="card-body p-0">
                      <div className="p-4" style={{ background: '#F8F9FA', borderBottom: '1px solid var(--agri-border-light)' }}>
                        <div className="d-flex justify-content-between align-items-start flex-wrap gap-3">
                          <div>
                            <h5 className="fw-bold mb-1" style={{ color: '#1565C0' }}>
                              <i className="bi bi-file-earmark-text me-2" />Record of Rights, Tenancy and Crops (RTC)
                            </h5>
                            <div style={{ fontSize: '0.85rem', color: 'var(--agri-text-secondary)' }}>
                              Village: <span className="fw-semibold text-dark me-3">{rtc.village}</span>
                              {rtc.hobli && <>Hobli: <span className="fw-semibold text-dark me-3">{rtc.hobli}</span></>}
                              Taluk: <span className="fw-semibold text-dark me-3">{rtc.taluk}</span>
                              District: <span className="fw-semibold text-dark">{rtc.district}</span>
                            </div>
                          </div>
                          <div className="text-end">
                            <div className="badge bg-primary text-white p-2" style={{ fontSize: '0.9rem' }}>
                              Survey No: {rtc.survey_number}{rtc.hissa_number ? ` / ${rtc.hissa_number}` : ''}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="row g-0">
                        <div className="col-md-6 p-4" style={{ borderRight: '1px solid var(--agri-border-light)' }}>
                          <h6 className="fw-bold mb-3" style={{ fontSize: '0.9rem', color: 'var(--agri-text-muted)', textTransform: 'uppercase' }}>Ownership Details</h6>
                          <table className="table table-borderless table-sm mb-0" style={{ fontSize: '0.9rem' }}>
                            <tbody>
                              <tr><td style={{ color: 'var(--agri-text-muted)', width: '120px' }}>Owner Name</td><td className="fw-bold">{rtc.owner_name}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Father&apos;s Name</td><td>{rtc.father_name || '—'}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Joint Owners</td><td>{rtc.joint_owners || 'None'}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Source</td><td><span className="badge bg-light text-dark">{rtc.source_system}</span></td></tr>
                            </tbody>
                          </table>
                        </div>
                        <div className="col-md-6 p-4">
                          <h6 className="fw-bold mb-3" style={{ fontSize: '0.9rem', color: 'var(--agri-text-muted)', textTransform: 'uppercase' }}>Land Details</h6>
                          <table className="table table-borderless table-sm mb-0" style={{ fontSize: '0.9rem' }}>
                            <tbody>
                              <tr><td style={{ color: 'var(--agri-text-muted)', width: '120px' }}>Total Extent</td><td className="fw-bold text-success">{rtc.total_extent || '—'}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Kharab Land</td><td className="text-danger">{rtc.kharab_land || '—'}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Net Extent</td><td className="fw-bold">{rtc.net_extent || '—'}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Soil Type</td><td>{rtc.soil_type || '—'}</td></tr>
                              <tr><td style={{ color: 'var(--agri-text-muted)' }}>Water Source</td><td>{rtc.water_source || '—'}</td></tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div className="p-3 text-center" style={{ background: '#FFFDE7', borderTop: '1px solid #FFF59D', fontSize: '0.8rem', color: '#F57F17' }}>
                        <i className="bi bi-shield-check me-2" />
                        Synced from {rtc.source_system} — Government Land Records Database
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state py-5">
              <i className="bi bi-map" style={{ fontSize: '2.5rem' }} />
              <div className="mt-3 fw-bold" style={{ fontSize: '1.1rem' }}>No Land Records Found</div>
              <div style={{ color: 'var(--agri-text-muted)' }}>We could not find any linked RTC or Bhoomi records for your profile.</div>
              <button className="btn btn-outline-primary mt-3">Link Aadhaar &amp; Fetch Records</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

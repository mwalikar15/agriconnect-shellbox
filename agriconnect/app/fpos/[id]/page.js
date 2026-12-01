'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import CompletenessRing from '../../components/CompletenessRing';
import { api } from '../../lib/api';
import FpoOverviewMap from '../../components/dashboards/FpoOverviewMap';
import FpoAlertsMap from '../../components/dashboards/FpoAlertsMap';
import { useAuth } from '../../lib/AuthContext';

export default function FpoDetailPage() {
  const { user } = useAuth();
  const params = useParams();
  const [fpo, setFpo] = useState(null);
  const [farmers, setFarmers] = useState([]);
  const [produce, setProduce] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  const isFpoAdmin = user?.role === 'fpo_admin';

  useEffect(() => {
    if (!params?.id) return;
    api.getFpo(params.id).then(d => {
      setFpo(d.fpo);
      setFarmers(d.farmers || []);
      setProduce(d.produce || []);
    }).catch(console.error).finally(() => setLoading(false));
  }, [params?.id]);

  if (loading) {
    return (
      <div className="empty-state" style={{ minHeight: '60vh' }}>
        <div className="spinner-border text-primary" style={{ width: '2.5rem', height: '2.5rem' }}></div>
        <div style={{ marginTop: '16px', fontSize: '0.95rem' }}>Loading FPO details...</div>
      </div>
    );
  }

  if (!fpo) {
    return (
      <div className="empty-state" style={{ minHeight: '50vh' }}>
        <i className="bi bi-building-x"></i>
        <div style={{ fontSize: '1.1rem', fontWeight: 600 }}>FPO not found</div>
        <Link href={isFpoAdmin ? "/" : "/fpos"} className="btn btn-primary mt-3">
          {isFpoAdmin ? "Back to Dashboard" : "Back to FPOs"}
        </Link>
      </div>
    );
  }

  const totalProduce = produce.reduce((a, p) => a + parseFloat(p.quantity || 0), 0);

  const tabs = [
    { key: 'overview', label: 'Overview', icon: 'bi-building' },
    { key: 'farmers', label: `Farmers (${fpo.farmer_count})`, icon: 'bi-people' },
    { key: 'produce', label: 'Produce Records', icon: 'bi-box-seam' },
  ];

  return (
    <div>
      {/* Breadcrumb */}
      <div className="d-flex align-items-center gap-2 mb-3">
        {isFpoAdmin ? (
          <Link href="/" style={{ color: 'var(--agri-text-muted)', textDecoration: 'none', fontSize: '0.85rem' }}>
            <i className="bi bi-arrow-left me-1"></i>FPO Admin
          </Link>
        ) : (
          <Link href="/fpos" style={{ color: 'var(--agri-text-muted)', textDecoration: 'none', fontSize: '0.85rem' }}>
            <i className="bi bi-arrow-left me-1"></i>FPOs
          </Link>
        )}
        <span style={{ color: 'var(--agri-text-muted)', fontSize: '0.85rem' }}>/</span>
        <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>{fpo.name}</span>
      </div>

      {/* Hero */}
      <div className="profile-hero">
        <div className="d-flex align-items-center gap-4 flex-wrap">
          <div style={{
            width: '72px', height: '72px', borderRadius: '18px',
            background: 'rgba(255,255,255,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '2rem', color: '#fff'
          }}>
            <i className="bi bi-building"></i>
          </div>
          <div style={{ flex: 1 }}>
            <h2 className="profile-name">{fpo.name}</h2>
            <div className="profile-meta d-flex gap-3 flex-wrap mt-1">
              <span><i className="bi bi-person me-1"></i>{fpo.contact_person}</span>
              {fpo.contact_phone && <span><i className="bi bi-telephone me-1"></i>{fpo.contact_phone}</span>}
              <span><i className="bi bi-geo-alt me-1"></i>{fpo.district}, {fpo.state}</span>
              {fpo.registration_no && <span style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}><i className="bi bi-hash me-1"></i>{fpo.registration_no}</span>}
            </div>
          </div>
          <div className="d-flex gap-4 text-center">
            <div style={{ background: 'rgba(255,255,255,0.15)', borderRadius: '12px', padding: '12px 20px' }}>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: '#fff' }}>{fpo.farmer_count}</div>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.75)', textTransform: 'uppercase' }}>Farmers</div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.15)', borderRadius: '12px', padding: '12px 20px' }}>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: '#fff' }}>{totalProduce.toFixed(0)}</div>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.75)', textTransform: 'uppercase' }}>Qtl Produce</div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="nav-tabs-agri">
        {tabs.map(tab => (
          <div
            key={tab.key}
            className={`nav-tab-item ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <i className={`bi ${tab.icon} me-2`}></i>{tab.label}
          </div>
        ))}
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="row g-4 animate-fade-in">
          <div className="col-6">
            <FpoOverviewMap farmers={farmers} />
          </div>
          <div className="col-6">
            <FpoAlertsMap farmers={farmers} />
          </div>
        </div>
      )}

      {/* Farmers Tab */}
      {activeTab === 'farmers' && (
        <div className="animate-fade-in">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div style={{ fontSize: '0.9rem', color: 'var(--agri-text-secondary)' }}>{farmers.length} registered farmers</div>
            <Link href={`/farmers/new`} className="btn btn-sm btn-primary">
              <i className="bi bi-person-plus me-1"></i>Add Farmer
            </Link>
          </div>
          <div className="card">
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Farmer</th>
                    <th>Phone</th>
                    <th>Location</th>
                    <th>Completeness</th>
                    <th>Joined</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {farmers.map((farmer, idx) => (
                    <tr key={`${farmer.id}-${idx}`}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: 'var(--agri-primary-bg)', color: 'var(--agri-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.82rem', fontWeight: 700 }}>
                            {farmer.name.charAt(0)}
                          </div>
                          <Link href={`/farmers/${farmer.id}`} style={{ textDecoration: 'none', color: 'var(--agri-text-primary)', fontWeight: 600 }}>
                            {farmer.name}
                          </Link>
                        </div>
                      </td>
                      <td style={{ fontSize: '0.88rem', fontFamily: 'monospace' }}>{farmer.phone}</td>
                      <td>
                        <div style={{ fontSize: '0.85rem' }}>{farmer.village}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>{farmer.district}</div>
                      </td>
                      <td><CompletenessRing value={farmer.completeness || 0} size={38} /></td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--agri-text-secondary)' }}>
                        {new Date(farmer.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}
                      </td>
                      <td>
                        <Link href={`/farmers/${farmer.id}`} className="btn btn-sm btn-outline-primary" style={{ fontSize: '0.78rem', padding: '4px 10px' }}>
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {farmers.length === 0 && (
              <div className="empty-state py-4">
                <i className="bi bi-people"></i>
                <div>No farmers registered to this FPO yet</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Produce Tab */}
      {activeTab === 'produce' && (
        <div className="animate-fade-in">
          <div className="card">
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Crop</th>
                    <th>Season</th>
                    <th>Quantity</th>
                    <th>Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {produce.map((p, i) => (
                    <tr key={i}>
                      <td><span className="badge-crop">{p.crop_name}</span></td>
                      <td style={{ fontSize: '0.85rem' }}>{p.season_name}</td>
                      <td className="fw-semibold">{p.quantity} {p.unit || 'qtl'}</td>
                      <td>{p.quality_grade ? <span className={`badge-grade ${p.quality_grade}`}>{p.quality_grade}</span> : '—'}</td>
                    </tr>
                  ))}
                  {produce.length === 0 && (
                    <tr><td colSpan={4}><div className="empty-state py-4"><i className="bi bi-box-seam"></i><div>No produce records</div></div></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

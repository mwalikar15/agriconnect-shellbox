'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function FpoAdminDashboard() {
  const [fpos, setFpos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    api.getFpos().then(d => setFpos(d.fpos || [])).catch(console.error).finally(() => setLoading(false));
  }, []);

  const handleDelete = async (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this FPO?')) return;
    setDeletingId(id);
    try {
      await api.deleteFpo(id);
      setFpos(prev => prev.filter(f => f.id !== id));
    } catch (err) {
      alert('Failed to delete FPO: ' + err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">Farmer Producer Organisations</h1>
          <p className="page-subtitle">{fpos.length} FPOs onboarded across Uttar Pradesh</p>
        </div>
        <button className="btn btn-primary" data-bs-toggle="modal" data-bs-target="#newFpoModal">
          <i className="bi bi-building-add me-2"></i>Add FPO
        </button>
      </div>

      {loading ? (
        <div className="empty-state"><div className="spinner-border text-primary"></div></div>
      ) : (
        <div className="row g-4">
          {fpos.map((fpo, idx) => (
            <div key={fpo.id} className="col-md-6 col-xl-4">
              <Link href={`/fpos/${fpo.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className={`card h-100 animate-fade-in stagger-${(idx % 4) + 1}`} style={{ cursor: 'pointer' }}>
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start mb-3">
                      <div style={{
                        width: '48px', height: '48px', borderRadius: '14px',
                        background: 'linear-gradient(135deg, var(--agri-primary-bg), #C8E6C9)',
                        color: 'var(--agri-primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '1.3rem'
                      }}>
                        <i className="bi bi-building"></i>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className="badge" style={{
                          background: 'var(--agri-primary-bg)',
                          color: 'var(--agri-primary)',
                          fontSize: '0.72rem', fontWeight: 600
                        }}>
                          {fpo.state}
                        </span>
                        <button
                          className="btn btn-sm btn-link text-danger p-0 m-0 d-flex align-items-center"
                          title="Delete FPO"
                          disabled={deletingId === fpo.id}
                          onClick={(e) => handleDelete(e, fpo.id)}
                          style={{ textDecoration: 'none' }}
                        >
                          {deletingId === fpo.id ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-trash3"></i>}
                        </button>
                      </div>
                    </div>

                    <h6 className="fw-bold mb-1" style={{ fontSize: '1.05rem' }}>{fpo.name}</h6>
                    <div style={{ fontSize: '0.82rem', color: 'var(--agri-text-secondary)', marginBottom: '12px' }}>
                      {fpo.address}
                    </div>

                    <div className="d-flex gap-4" style={{ fontSize: '0.82rem' }}>
                      <div>
                        <div style={{ color: 'var(--agri-text-muted)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Members</div>
                        <div className="fw-bold" style={{ fontSize: '1.1rem' }}>{fpo.farmer_count}</div>
                      </div>
                      <div>
                        <div style={{ color: 'var(--agri-text-muted)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>District</div>
                        <div className="fw-semibold">{fpo.district}</div>
                      </div>
                    </div>

                    <hr style={{ borderColor: 'var(--agri-border-light)', margin: '14px 0' }} />

                    <div className="d-flex justify-content-between align-items-center">
                      <div style={{ fontSize: '0.82rem', color: 'var(--agri-text-secondary)' }}>
                        <i className="bi bi-person me-1"></i>{fpo.contact_person}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--agri-text-muted)', fontFamily: 'monospace' }}>
                        {fpo.registration_no}
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

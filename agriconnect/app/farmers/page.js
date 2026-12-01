'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import CompletenessRing from '../components/CompletenessRing';
import { api } from '../lib/api';

export default function FarmersListPage() {
  const [farmers, setFarmers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [page, setPage] = useState(1);
  const perPage = 20;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getFarmers({
        search, state: stateFilter, district: districtFilter, page, limit: perPage,
      });
      setFarmers(data.farmers || []);
      setTotal(data.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [search, stateFilter, districtFilter, page]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.ceil(total / perPage);
  const states = [...new Set(farmers.map(f => f.state).filter(Boolean))];
  const districts = [...new Set(farmers.filter(f => !stateFilter || f.state === stateFilter).map(f => f.district).filter(Boolean))];

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">Farmers</h1>
          <p className="page-subtitle">{total} farmer records across Uttar Pradesh</p>
        </div>
        <Link href="/farmers/new" className="btn btn-primary">
          <i className="bi bi-person-plus me-2"></i>Register Farmer
        </Link>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <div className="topnav-search" style={{ maxWidth: '280px' }}>
          <i className="bi bi-search"></i>
          <input
            type="text"
            className="form-control"
            placeholder="Search name, phone, village..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            id="farmer-search"
          />
        </div>
        <select
          className="form-select"
          value={stateFilter}
          onChange={e => { setStateFilter(e.target.value); setDistrictFilter(''); setPage(1); }}
          id="state-filter"
        >
          <option value="">All States</option>
          <option value="Uttar Pradesh">Uttar Pradesh</option>
        </select>
        <select
          className="form-select"
          value={districtFilter}
          onChange={e => { setDistrictFilter(e.target.value); setPage(1); }}
          id="district-filter"
        >
          <option value="">All Districts</option>
          {districts.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        {(search || stateFilter || districtFilter) && (
          <button className="btn btn-outline-primary btn-sm" onClick={() => { setSearch(''); setStateFilter(''); setDistrictFilter(''); setPage(1); }}>
            <i className="bi bi-x-lg me-1"></i>Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="card">
        {loading ? (
          <div className="empty-state">
            <div className="spinner-border text-primary" role="status" style={{ width: '2rem', height: '2rem' }}></div>
            <div style={{ fontSize: '0.9rem', marginTop: '12px' }}>Loading farmers...</div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover mb-0">
              <thead>
                <tr>
                  <th>Farmer</th>
                  <th>Phone</th>
                  <th>Location</th>
                  <th>FPO</th>
                  <th>Completeness</th>
                  <th>Registered</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {farmers.map((farmer, idx) => (
                  <tr key={`${farmer.id}-${idx}`}>
                    <td>
                      <Link href={`/farmers/${farmer.id}`} style={{ textDecoration: 'none', color: 'var(--agri-text-primary)', fontWeight: 600 }}>
                        <div className="d-flex align-items-center gap-2">
                          <div style={{
                            width: '34px', height: '34px', borderRadius: '10px',
                            background: 'linear-gradient(135deg, var(--agri-primary-bg), var(--agri-primary-lighter))',
                            color: 'var(--agri-primary)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '0.82rem', fontWeight: 700
                          }}>
                            {farmer.name.charAt(0)}
                          </div>
                          {farmer.name}
                        </div>
                      </Link>
                    </td>
                    <td style={{ fontSize: '0.88rem', fontFamily: 'monospace' }}>{farmer.phone}</td>
                    <td>
                      <div style={{ fontSize: '0.85rem' }}>{farmer.village}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>{farmer.district}, {farmer.state}</div>
                    </td>
                    <td>
                      {farmer.fpo_name ? (
                        <Link href={`/fpos/${farmer.fpo_id}`} className="badge-crop" style={{ textDecoration: 'none' }}>
                          {farmer.fpo_name.length > 18 ? farmer.fpo_name.slice(0, 18) + '…' : farmer.fpo_name}
                        </Link>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--agri-text-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      <CompletenessRing value={farmer.completeness || 0} size={42} />
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--agri-text-secondary)' }}>
                      {new Date(farmer.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}
                    </td>
                    <td>
                      <Link href={`/farmers/${farmer.id}`} className="btn btn-sm btn-outline-primary" style={{ fontSize: '0.78rem', padding: '4px 12px' }}>
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && farmers.length === 0 && (
          <div className="empty-state">
            <i className="bi bi-search"></i>
            <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>No farmers found</div>
            <div style={{ fontSize: '0.82rem' }}>Try adjusting your search or filters</div>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="pagination-agri">
          <button className="page-btn" onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1}>
            <i className="bi bi-chevron-left"></i>
          </button>
          {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => i + 1).map(p => (
            <button key={p} className={`page-btn ${p === page ? 'active' : ''}`} onClick={() => setPage(p)}>
              {p}
            </button>
          ))}
          <button className="page-btn" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages}>
            <i className="bi bi-chevron-right"></i>
          </button>
        </div>
      )}
    </div>
  );
}

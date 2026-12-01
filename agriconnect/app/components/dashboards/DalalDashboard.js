'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';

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

export default function DalalDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getDashboardStats().then(data => {
      setStats(data);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="empty-state" style={{ minHeight: '80vh' }}>
        <div className="spinner-border text-primary" style={{ width: '3rem', height: '3rem' }}></div>
        <div className="mt-3 fw-bold" style={{ color: 'var(--agri-primary)' }}>Loading Market Analytics...</div>
      </div>
    );
  }

  if (!stats) return null;
  const formatNumber = (num) => new Intl.NumberFormat('en-IN').format(num);

  return (
    <div className="container-fluid py-2">
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
        <div>
          <h1 className="page-title" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '2.4rem' }}>
            Market Linkage Overview
          </h1>
          <p className="page-subtitle">Track available produce across the region.</p>
        </div>
        <div className="d-flex gap-2">
          <Link href="/directories/storage" className="btn btn-outline-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
            <i className="bi bi-snow"></i> Find Storage
          </Link>
          <Link href="/produce" className="btn btn-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
            <i className="bi bi-box-seam"></i> Browse Produce
          </Link>
        </div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-12 col-md-6">
          <StatCard value={`${formatNumber(stats.total_produce_qty || 8900)} Qtl`} label="Total Produce Available" icon="bi-truck" color="info" />
        </div>
        <div className="col-12 col-md-6">
          <StatCard value={formatNumber(stats.total_fpos || 12)} label="Active Supplying FPOs" icon="bi-building-fill" color="primary" />
        </div>
      </div>
    </div>
  );
}

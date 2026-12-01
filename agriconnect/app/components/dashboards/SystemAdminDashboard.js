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

export default function SystemAdminDashboard() {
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
        <div className="mt-3 fw-bold" style={{ color: 'var(--agri-primary)' }}>Loading System Analytics...</div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="empty-state">
        <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '2rem' }}></i>
        <div className="mt-2">Failed to load dashboard statistics.</div>
      </div>
    );
  }

  const formatNumber = (num) => new Intl.NumberFormat('en-IN').format(num);

  return (
    <div className="container-fluid py-2">
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
        <div>
          <h1 className="page-title" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '2.4rem' }}>
            System Admin Overview
          </h1>
          <p className="page-subtitle">Global platform metrics across all FPOs and Farmers</p>
        </div>
        <div className="d-flex gap-2">
          <Link href="/fpos" className="btn btn-outline-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
            <i className="bi bi-building"></i> Manage FPOs
          </Link>
          <Link href="/broadcasts" className="btn btn-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
            <i className="bi bi-megaphone-fill"></i> System Broadcast
          </Link>
        </div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-12 col-md-6 col-xl-3">
          <StatCard 
            value={formatNumber(stats.total_farmers)} 
            label="Total Farmers" 
            icon="bi-people-fill" 
            color="primary" 
            change="+12% MT"
          />
        </div>
        <div className="col-12 col-md-6 col-xl-3">
          <StatCard 
            value={formatNumber(stats.total_fpos)} 
            label="Active FPOs" 
            icon="bi-building-fill" 
            color="accent" 
            change="+2"
          />
        </div>
        <div className="col-12 col-md-6 col-xl-3">
          <StatCard 
            value={`${formatNumber(stats.total_produce_qty)} Qtl`} 
            label="Total Produce Logged" 
            icon="bi-box-seam-fill" 
            color="info" 
            change="+4.5%"
          />
        </div>
        <div className="col-12 col-md-6 col-xl-3">
          <StatCard 
            value={formatNumber(stats.open_tickets)} 
            label="Open Support Tickets" 
            icon="bi-envelope-paper-fill" 
            color="danger" 
          />
        </div>
      </div>
    </div>
  );
}

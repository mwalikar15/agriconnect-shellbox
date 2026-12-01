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

export default function AgronomistDashboard() {
  return (
    <div className="container-fluid py-2">
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
        <div>
          <h1 className="page-title" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '2.4rem' }}>
            R&D and Agronomy Overview
          </h1>
          <p className="page-subtitle">Manage Package of Practices (POP), Educational Content and Climate Intelligence.</p>
        </div>
        <div className="d-flex gap-2">
          <Link href="/advisories" className="btn btn-outline-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
            <i className="bi bi-shield-exclamation"></i> Publish Advisory
          </Link>
          <Link href="/pop-library" className="btn btn-primary d-flex align-items-center gap-2" style={{ padding: '8px 20px', borderRadius: '10px' }}>
            <i className="bi bi-journal-richtext"></i> Update POP
          </Link>
        </div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-12 col-md-4">
          <StatCard value="24" label="Active Advisories" icon="bi-shield-check" color="accent" />
        </div>
        <div className="col-12 col-md-4">
          <StatCard value="12" label="Crops Covered" icon="bi-brightness-alt-high-fill" color="primary" />
        </div>
        <div className="col-12 col-md-4">
          <StatCard value="89%" label="Weather Sync Success" icon="bi-cloud-check-fill" color="info" />
        </div>
      </div>
    </div>
  );
}

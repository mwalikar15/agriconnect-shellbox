'use client';

import { useState } from 'react';

export default function GeoDirectory({ title, subtitle, icon, data, renderCard }) {
  const [radius, setRadius] = useState(25);
  const [search, setSearch] = useState('');

  // Mock geo-filtering simply by filtering on the hardcoded `distance_km` property
  const filteredData = data.filter(item => 
    item.distance_km <= radius && 
    (!search || item.name.toLowerCase().includes(search.toLowerCase()) || item.location_desc.toLowerCase().includes(search.toLowerCase()))
  ).sort((a, b) => a.distance_km - b.distance_km);

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title d-flex align-items-center gap-3">
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--agri-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
              <i className={`bi ${icon}`}></i>
            </div>
            {title}
          </h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
      </div>

      <div className="card mb-4" style={{ background: 'var(--agri-bg)', border: '1px solid var(--agri-border-light)' }}>
         <div className="card-body p-4">
            <h6 className="fw-bold mb-3"><i className="bi bi-geo-alt-fill text-primary me-2"></i>Location Radius Search</h6>
            <div className="row align-items-end g-3">
               <div className="col-md-5">
                  <label className="form-label fw-semibold" style={{ fontSize: '0.85rem' }}>Reference Location (Farmer/Farm)</label>
                  <div className="input-group">
                     <span className="input-group-text bg-white"><i className="bi bi-crosshair"></i></span>
                     <input type="text" className="form-control" placeholder="Search village or use GPS..." defaultValue="Current Location (Mock)" disabled />
                  </div>
               </div>
               <div className="col-md-4">
                  <label className="form-label fw-semibold d-flex justify-content-between" style={{ fontSize: '0.85rem' }}>
                     <span>Search Radius</span>
                     <span className="text-primary">{radius} km</span>
                  </label>
                  <input type="range" className="form-range" min="5" max="100" step="5" value={radius} onChange={e => setRadius(parseInt(e.target.value))} />
               </div>
               <div className="col-md-3">
                  <input type="text" className="form-control" placeholder="Filter by name..." value={search} onChange={e => setSearch(e.target.value)} />
               </div>
            </div>
         </div>
      </div>

      <div className="row g-4">
         {filteredData.length > 0 ? filteredData.map(item => (
            <div key={item.id} className="col-md-6 col-lg-4 animate-fade-in">
               {renderCard(item)}
            </div>
         )) : (
            <div className="col-12">
               <div className="empty-state py-5">
                  <i className={`bi ${icon}`} style={{ fontSize: '2.5rem' }}></i>
                  <div className="mt-3 fw-bold" style={{ fontSize: '1.1rem' }}>No providers found within {radius}km</div>
                  <div style={{ color: 'var(--agri-text-muted)' }}>Try expanding your search radius.</div>
               </div>
            </div>
         )}
      </div>
    </div>
  );
}

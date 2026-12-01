'use client';

import { useState } from 'react';
import { agroWasteRecords, getFarmerById } from '../lib/mockData';

export default function AgroWastePage() {
  const [wasteFilter, setWasteFilter] = useState('');
  
  const filteredRecords = agroWasteRecords.filter(r => !wasteFilter || r.waste_type === wasteFilter);
  const wasteTypes = [...new Set(agroWasteRecords.map(r => r.waste_type))];

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">Agro-Waste Availability</h1>
          <p className="page-subtitle">Track available biomass (stubble, husk, straw) for market linkage</p>
        </div>
        <button className="btn btn-primary" onClick={() => alert('Mock: Log Agro-Waste Dialog')}>
          <i className="bi bi-plus-lg me-2"></i>Log Agro-Waste
        </button>
      </div>

      <div className="filter-bar mb-4">
         <select className="form-select" value={wasteFilter} onChange={e => setWasteFilter(e.target.value)}>
            <option value="">All Waste Types</option>
            {wasteTypes.map(t => <option key={t} value={t}>{t}</option>)}
         </select>
         <select className="form-select">
            <option value="">All Regions</option>
            <option value="uttar pradesh">Uttar Pradesh</option>
         </select>
         <select className="form-select">
            <option value="">Availability</option>
            <option value="now">Available Now</option>
            <option value="future">Upcoming</option>
         </select>
      </div>

      <div className="card">
         <div className="table-responsive">
            <table className="table table-hover mb-0">
               <thead>
                  <tr>
                     <th>Waste Type</th>
                     <th>Quantity</th>
                     <th>Availability Window</th>
                     <th>Location</th>
                     <th>Farmer / Source</th>
                     <th>Action</th>
                  </tr>
               </thead>
               <tbody>
                  {filteredRecords.map(r => {
                     const farmer = getFarmerById(r.farmer_id);
                     const isAvailable = new Date(r.available_from) <= new Date() && new Date(r.available_to) >= new Date();
                     
                     return (
                        <tr key={r.id}>
                           <td>
                              <div className="fw-semibold" style={{ fontSize: '0.95rem' }}>{r.waste_type}</div>
                           </td>
                           <td className="fw-bold" style={{ color: '#2E7D32' }}>{r.quantity} {r.unit}</td>
                           <td>
                              {isAvailable ? (
                                 <span className="badge bg-success" style={{ fontSize: '0.7rem' }}>Available Now</span>
                              ) : (
                                 <div style={{ fontSize: '0.8rem' }}>
                                    {new Date(r.available_from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} - {new Date(r.available_to).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                 </div>
                              )}
                           </td>
                           <td>
                              <div style={{ fontSize: '0.85rem' }}>{r.village}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>{farmer?.district}, {farmer?.state}</div>
                           </td>
                           <td>
                              <div style={{ fontSize: '0.85rem', fontWeight: 500 }}>{farmer?.name}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', fontFamily: 'monospace' }}>{farmer?.phone}</div>
                           </td>
                           <td>
                              <button className="btn btn-sm btn-outline-success" style={{ fontSize: '0.75rem', padding: '4px 10px' }}>Connect Buyer</button>
                           </td>
                        </tr>
                     )
                  })}
                  {filteredRecords.length === 0 && (
                     <tr>
                        <td colSpan={6}>
                           <div className="empty-state py-5">
                              <i className="bi bi-recycle" style={{ fontSize: '2rem' }}></i>
                              <div>No agro-waste records match your filters.</div>
                           </div>
                        </td>
                     </tr>
                  )}
               </tbody>
            </table>
         </div>
      </div>
    </div>
  );
}

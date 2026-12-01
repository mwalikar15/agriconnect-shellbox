'use client';

import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function ProducePage() {
  const [cropFilter, setCropFilter] = useState('');
  const [produceRecords, setProduceRecords] = useState([]);
  const [crops, setCrops] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add Produce Form State
  const [showModal, setShowModal] = useState(false);
  const [newProduce, setNewProduce] = useState({
    farmer_id: '',
    crop_id: '',
    quantity: '',
    quality_grade: '',
    available_from: '',
    village: ''
  });

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      api.getProduceRecords(), 
      api.getCrops(),
      api.getFarmers()
    ]).then(([pData, cData, fData]) => {
      setProduceRecords(pData.produce || []);
      setCrops(cData.crops || []);
      setFarmers(fData.farmers || []);
    }).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);
  
  const filteredRecords = produceRecords.filter(pr => !cropFilter || pr.crop_id.toString() === cropFilter);

  const handleAddProduce = async (e) => {
    e.preventDefault();
    try {
      await api.createProduce({
        ...newProduce,
        source: 'farmer',
        unit: 'quintal',
        harvested_on: newProduce.available_from // fallback default
      });
      setShowModal(false);
      setNewProduce({ farmer_id: '', crop_id: '', quantity: '', quality_grade: '', available_from: '', village: '' });
      fetchData(); // Refresh table
    } catch (err) {
      alert('Failed to add produce: ' + err.message);
    }
  };

  if (loading && produceRecords.length === 0) return <div className="empty-state"><div className="spinner-border text-primary"></div></div>;

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">Produce Records</h1>
          <p className="page-subtitle">Track available produce across farmers and FPOs</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <i className="bi bi-plus-lg me-2"></i>Add Produce
        </button>
      </div>

      <div className="filter-bar">
         <select className="form-select" value={cropFilter} onChange={e => setCropFilter(e.target.value)}>
            <option value="">All Crops</option>
            {crops.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
         </select>
         <select className="form-select">
            <option value="">All Regions</option>
            <option value="uttar pradesh">Uttar Pradesh</option>
         </select>
         <select className="form-select">
            <option value="">Availability</option>
            <option value="now">Available Now</option>
            <option value="future">Upcoming (30 days)</option>
         </select>
      </div>

      <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
         <div className="table-responsive">
            <table className="table table-hover mb-0">
               <thead>
                  <tr>
                     <th>Crop</th>
                     <th>Quantity</th>
                     <th>Grade</th>
                     <th>Availability</th>
                     <th>Location</th>
                     <th>Source</th>
                     <th>Action</th>
                  </tr>
               </thead>
               <tbody>
                  {filteredRecords.map(pr => {
                     const isAvailable = new Date(pr.available_from) <= new Date();
                     
                     return (
                        <tr key={pr.id}>
                           <td>
                              <div className="fw-semibold" style={{ fontSize: '0.95rem' }}>{pr.crop_name}</div>
                           </td>
                           <td className="fw-bold" style={{ color: 'var(--agri-primary)' }}>{pr.quantity} {pr.unit}</td>
                           <td>{pr.quality_grade ? <span className={`badge-grade ${pr.quality_grade}`}>{pr.quality_grade}</span> : '—'}</td>
                           <td>
                              {isAvailable ? (
                                 <span className="badge bg-success" style={{ fontSize: '0.7rem' }}>Available Now</span>
                              ) : (
                                 <div style={{ fontSize: '0.8rem' }}>From {pr.available_from ? new Date(pr.available_from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}</div>
                              )}
                           </td>
                           <td>
                              <div style={{ fontSize: '0.85rem' }}>{pr.village || '—'}</div>
                              {pr.district && <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>{pr.district}{pr.state ? `, ${pr.state}` : ''}</div>}
                           </td>
                           <td>
                              <span className="badge" style={{ background: pr.source === 'farmer' ? 'var(--agri-primary-bg)' : '#E3F2FD', color: pr.source === 'farmer' ? 'var(--agri-primary)' : 'var(--agri-info)', fontSize: '0.72rem' }}>
                                {pr.source === 'farmer' ? 'Individual' : 'FPO Bulk'}
                              </span>
                           </td>
                           <td>
                              <button className="btn btn-sm btn-outline-primary" style={{ fontSize: '0.75rem', padding: '4px 10px' }} onClick={() => alert('Mock: View Produce Details')}>Details</button>
                           </td>
                        </tr>
                     )
                  })}
                  {filteredRecords.length === 0 && !loading && (
                     <tr>
                        <td colSpan={7}>
                           <div className="empty-state py-5 text-center">
                              <i className="bi bi-box-seam text-muted" style={{ fontSize: '2.5rem' }}></i>
                              <h5 className="fw-bold text-muted mt-3">No Produce Records Found</h5>
                              <p className="text-muted">Click 'Add Produce' to log new available stock.</p>
                           </div>
                        </td>
                     </tr>
                  )}
               </tbody>
            </table>
         </div>
      </div>

      {showModal && (
        <div className="modal-backdrop fade show" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}></div>
      )}
      <div className={`modal fade ${showModal ? 'show d-block' : ''}`} tabIndex="-1">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow" style={{ borderRadius: '16px' }}>
            <div className="modal-header border-0 pb-0">
              <h5 className="modal-title fw-bold">Log Produce Availability</h5>
              <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleAddProduce}>
                <div className="mb-3">
                  <label className="form-label">Farmer Profile</label>
                  <select className="form-select" required value={newProduce.farmer_id} onChange={e => setNewProduce({...newProduce, farmer_id: e.target.value})}>
                     <option value="">-- Select Farmer --</option>
                     {farmers.map(f => <option key={f.id} value={f.id}>{f.name} ({f.state})</option>)}
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label">Crop</label>
                  <select className="form-select" required value={newProduce.crop_id} onChange={e => setNewProduce({...newProduce, crop_id: e.target.value})}>
                     <option value="">-- Select Crop --</option>
                     {crops.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label">Quantity (Quintals)</label>
                    <input type="number" step="0.1" className="form-control" required value={newProduce.quantity} onChange={e => setNewProduce({...newProduce, quantity: e.target.value})} placeholder="e.g. 50" />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label">Quality Grade</label>
                    <select className="form-select" value={newProduce.quality_grade} onChange={e => setNewProduce({...newProduce, quality_grade: e.target.value})}>
                      <option value="">-- Select Grade --</option>
                      <option value="A">Grade A (Premium)</option>
                      <option value="B">Grade B (Standard)</option>
                      <option value="C">Grade C (Processing)</option>
                    </select>
                  </div>
                </div>
                <div className="row g-3 mb-4">
                  <div className="col-sm-6">
                    <label className="form-label">Availability Date</label>
                    <input type="date" className="form-control" required value={newProduce.available_from} onChange={e => setNewProduce({...newProduce, available_from: e.target.value})} />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label">Village Location</label>
                    <input type="text" className="form-control" required value={newProduce.village} onChange={e => setNewProduce({...newProduce, village: e.target.value})} placeholder="Location of produce" />
                  </div>
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-light" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Save Produce</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

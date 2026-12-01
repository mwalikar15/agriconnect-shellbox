'use client';

import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function SchemesPage() {
  const [farmers, setFarmers] = useState([]);
  const [schemes, setSchemes] = useState([]);
  const [selectedFarmerId, setSelectedFarmerId] = useState('');
  const [matchedSchemes, setMatchedSchemes] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Add Scheme Modal State
  const [showModal, setShowModal] = useState(false);
  const [newScheme, setNewScheme] = useState({
    name: '', provider: '', description: '', amount: '', eligible_states: 'All', max_land_acres: ''
  });

  const fetchData = () => {
    setLoading(true);
    Promise.all([api.getFarmers(), api.getGovtSchemes()]).then(([fData, sData]) => {
      setFarmers(fData.farmers || []);
      setSchemes(sData.schemes || []);
    }).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const checkEligibility = () => {
    if (!selectedFarmerId) return;
    const farmer = farmers.find(f => f.id === parseInt(selectedFarmerId));
    if (!farmer) return;

    const matches = schemes.filter(scheme => {
       const states = scheme.eligible_states ? (Array.isArray(scheme.eligible_states) ? scheme.eligible_states : [scheme.eligible_states]) : ['All'];
       const stateMatch = states.includes('All') || states.includes(farmer.state);
       const landMatch = (farmer.total_land_acres || 0) <= (scheme.max_land_acres || 9999);
       return stateMatch && landMatch;
    });
    
    setMatchedSchemes(matches);
  };

  const handleAddScheme = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...newScheme,
        eligible_states: newScheme.eligible_states.split(',').map(s => s.trim())
      };
      await api.createScheme(payload);
      setShowModal(false);
      setNewScheme({ name: '', provider: '', description: '', amount: '', eligible_states: 'All', max_land_acres: '' });
      fetchData(); // refresh list
    } catch (err) {
      alert('Failed to add scheme: ' + err.message);
    }
  };

  if (loading && schemes.length === 0) return <div className="empty-state"><div className="spinner-border text-primary"></div></div>;

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">Government Schemes</h1>
          <p className="page-subtitle">Directory of subsidies, insurance, and matching engine</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <i className="bi bi-plus-lg me-2"></i>Add Scheme
        </button>
      </div>

      <div className="row g-4 mb-5">
         <div className="col-lg-8">
            <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
               <div className="card-body p-4">
                  <h6 className="fw-bold mb-4" style={{ color: 'var(--agri-primary)' }}><i className="bi bi-magic me-2"></i>Eligibility Matcher</h6>
                  <div className="row g-3 align-items-end">
                     <div className="col-md-8">
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>Select Farmer Profile</label>
                        <select className="form-select" value={selectedFarmerId} onChange={e => setSelectedFarmerId(e.target.value)}>
                           <option value="">-- Choose a farmer --</option>
                           {farmers.map(f => (
                              <option key={f.id} value={f.id}>{f.name} ({f.state} - {f.total_land_acres || 0} acres)</option>
                           ))}
                        </select>
                     </div>
                     <div className="col-md-4">
                        <button className="btn btn-primary w-100" onClick={checkEligibility} disabled={!selectedFarmerId}>
                           Run Match
                        </button>
                     </div>
                  </div>

                  {matchedSchemes && (
                     <div className="mt-4 p-4 animate-fade-in" style={{ background: '#F8F9FA', borderRadius: '12px', border: '1px solid var(--agri-border-light)' }}>
                        <h6 className="fw-bold mb-3 text-success">
                           <i className="bi bi-check-circle-fill me-2"></i>Found {matchedSchemes.length} Eligible Schemes
                        </h6>
                        {matchedSchemes.length > 0 ? (
                           <div className="d-flex flex-column gap-2">
                              {matchedSchemes.map(s => (
                                 <div key={s.id} className="p-3 bg-white shadow-sm" style={{ borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                                    <div className="d-flex justify-content-between">
                                       <span className="fw-bold text-primary">{s.name}</span>
                                       <span className="badge bg-success">{s.amount}</span>
                                    </div>
                                    <div style={{ fontSize: '0.85rem', color: 'var(--agri-text-secondary)', marginTop: '4px' }}>{s.description}</div>
                                 </div>
                              ))}
                           </div>
                        ) : (
                           <div style={{ fontSize: '0.85rem', color: 'var(--agri-text-muted)' }}>No schemes matched the criteria for this farmer.</div>
                        )}
                     </div>
                  )}
               </div>
            </div>
         </div>
      </div>

      <h5 className="fw-bold mb-4">All Schemes Directory</h5>
      <div className="row g-4">
         {schemes.map(scheme => {
            const states = scheme.eligible_states ? (Array.isArray(scheme.eligible_states) ? scheme.eligible_states : [scheme.eligible_states]) : [];
            return (
              <div key={scheme.id} className="col-md-6 col-xl-4 animate-fade-in">
                 <div className="card h-100 shadow-sm border-0 hover-lift" style={{ borderRadius: '16px' }}>
                    <div className="card-body p-4">
                       <div className="d-flex justify-content-between align-items-start mb-3">
                          <span className={`badge ${(scheme.provider || '').includes('Central') ? 'bg-primary' : 'bg-info text-dark'}`}>{scheme.provider}</span>
                       </div>
                       <h5 className="fw-bold mb-2" style={{ fontSize: '1.15rem' }}>{scheme.name}</h5>
                       <div className="text-success fw-bold mb-3" style={{ fontSize: '1.25rem' }}>{scheme.amount}</div>
                       <p style={{ fontSize: '0.9rem', color: 'var(--agri-text-secondary)', minHeight: '60px' }}>{scheme.description}</p>
                       
                       <hr style={{ borderColor: 'var(--agri-border-light)' }} />
                       
                       <div className="d-flex gap-2 flex-wrap">
                          {states.map(state => (
                             <span key={state} className="badge bg-light text-dark border" style={{ fontSize: '0.75rem' }}><i className="bi bi-geo-alt me-1 text-muted"></i>{state}</span>
                          ))}
                          {(scheme.max_land_acres && scheme.max_land_acres < 999) ? (
                             <span className="badge bg-light text-dark border" style={{ fontSize: '0.75rem' }}><i className="bi bi-rulers me-1 text-muted"></i>Max {scheme.max_land_acres} acres</span>
                          ) : null}
                       </div>
                    </div>
                 </div>
              </div>
            );
         })}
         {schemes.length === 0 && !loading && (
           <div className="col-12">
             <div className="empty-state p-5 text-center bg-white shadow-sm" style={{ borderRadius: '16px' }}>
               <i className="bi bi-folder2-open text-muted mb-3 d-block" style={{ fontSize: '2.5rem' }}></i>
               <h5 className="fw-bold text-muted">No Schemes Found</h5>
               <p className="text-muted mb-0">Click 'Add Scheme' to populate the directory.</p>
             </div>
           </div>
         )}
      </div>

      {showModal && (
        <div className="modal-backdrop fade show" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}></div>
      )}
      <div className={`modal fade ${showModal ? 'show d-block' : ''}`} tabIndex="-1">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow" style={{ borderRadius: '16px' }}>
            <div className="modal-header border-0 pb-0">
              <h5 className="modal-title fw-bold">Add New Scheme</h5>
              <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleAddScheme}>
                <div className="mb-3">
                  <label className="form-label">Scheme Name</label>
                  <input type="text" className="form-control" required value={newScheme.name} onChange={e => setNewScheme({...newScheme, name: e.target.value})} placeholder="e.g., PM-KISAN" />
                </div>
                <div className="mb-3">
                  <label className="form-label">Provider / Ministry</label>
                  <input type="text" className="form-control" required value={newScheme.provider} onChange={e => setNewScheme({...newScheme, provider: e.target.value})} placeholder="e.g., Central Government" />
                </div>
                <div className="mb-3">
                  <label className="form-label">Description</label>
                  <textarea className="form-control" required rows="3" value={newScheme.description} onChange={e => setNewScheme({...newScheme, description: e.target.value})}></textarea>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label">Financial Amount</label>
                    <input type="text" className="form-control" required value={newScheme.amount} onChange={e => setNewScheme({...newScheme, amount: e.target.value})} placeholder="e.g., ₹6000/year" />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label">Max Land Acres Limit</label>
                    <input type="number" step="0.1" className="form-control" value={newScheme.max_land_acres} onChange={e => setNewScheme({...newScheme, max_land_acres: e.target.value})} placeholder="Leave empty for none" />
                  </div>
                </div>
                <div className="mb-4">
                  <label className="form-label">Eligible States (comma separated)</label>
                  <input type="text" className="form-control" value={newScheme.eligible_states} onChange={e => setNewScheme({...newScheme, eligible_states: e.target.value})} placeholder="All, Karnataka, Bihar..." />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-light" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Save Scheme</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

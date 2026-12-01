'use client';

import { useState } from 'react';
import { broadcasts, crops } from '../lib/mockData';

export default function BroadcastsPage() {
  const [showModal, setShowModal] = useState(false);
  
  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">Broadcasts</h1>
          <p className="page-subtitle">Send targeted alerts and advisories to farmers</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <i className="bi bi-send-fill me-2"></i>New Broadcast
        </button>
      </div>

      <div className="row g-4">
         <div className="col-12">
            <h6 className="fw-bold mb-3"><i className="bi bi-clock-history me-2"></i>Recent Broadcasts</h6>
            {broadcasts.map(b => (
               <div key={b.id} className="broadcast-card animate-fade-in">
                  <div className="d-flex justify-content-between align-items-start mb-2">
                     <span className={`broadcast-channel ${b.channel}`}>
                        <i className={`bi ${b.channel === 'sms' ? 'bi-chat-text-fill' : 'bi-phone-vibrate-fill'} me-1`}></i>
                        {b.channel === 'sms' ? 'SMS' : 'In-App'}
                     </span>
                     <span style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>
                        {new Date(b.sent_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                     </span>
                  </div>
                  
                  <div style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--agri-text-primary)', marginBottom: '12px' }}>
                     "{b.body}"
                  </div>
                  
                  <div className="d-flex justify-content-between align-items-end flex-wrap gap-2">
                     <div className="d-flex gap-2 flex-wrap">
                        {Object.entries(b.filter_criteria).map(([k, v]) => (
                           <span key={k} className="badge bg-light text-dark border" style={{ fontSize: '0.7rem' }}>
                              <span style={{ opacity: 0.6, marginRight: '4px', textTransform: 'capitalize' }}>{k.replace('_id', '')}:</span>
                              {k === 'crop_id' ? crops.find(c => c.id === v)?.name || v : v}
                           </span>
                        ))}
                     </div>
                     <div className="d-flex align-items-center gap-3" style={{ fontSize: '0.8rem' }}>
                        <span style={{ color: 'var(--agri-text-secondary)' }}><i className="bi bi-person me-1"></i>{b.sent_by}</span>
                        <span className="badge bg-success" style={{ padding: '4px 8px' }}><i className="bi bi-check2-all me-1"></i>Delivered to {b.recipient_count}</span>
                     </div>
                  </div>
               </div>
            ))}
         </div>
      </div>

      {showModal && (
         <>
            <div className="modal-backdrop fade show" style={{ zIndex: 1040 }}></div>
            <div className="modal fade show d-block" tabIndex="-1" style={{ zIndex: 1050 }} role="dialog">
               <div className="modal-dialog modal-lg modal-dialog-centered">
                  <div className="modal-content" style={{ borderRadius: 'var(--agri-radius-lg)', border: 'none' }}>
                     <div className="modal-header" style={{ borderBottom: '1px solid var(--agri-border-light)' }}>
                        <h5 className="modal-title fw-bold">New Broadcast Message</h5>
                        <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
                     </div>
                     <div className="modal-body p-4">
                        <div className="row g-4">
                           <div className="col-md-7">
                              <label className="form-label fw-semibold">Message Content</label>
                              <textarea className="form-control mb-3" rows={4} placeholder="Type your advisory or alert here..."></textarea>
                              
                              <label className="form-label fw-semibold">Delivery Channel</label>
                              <div className="d-flex gap-3">
                                 <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="chanSms" defaultChecked />
                                    <label className="form-check-label" htmlFor="chanSms">SMS Text Message</label>
                                 </div>
                                 <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="chanApp" defaultChecked />
                                    <label className="form-check-label" htmlFor="chanApp">In-App Push</label>
                                 </div>
                              </div>
                           </div>
                           <div className="col-md-5">
                              <div style={{ background: 'var(--agri-bg)', padding: '16px', borderRadius: 'var(--agri-radius-md)' }}>
                                 <h6 className="fw-bold mb-3" style={{ fontSize: '0.9rem' }}><i className="bi bi-funnel-fill me-2"></i>Target Audience Filters</h6>
                                 
                                 <div className="mb-2">
                                    <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>State / Region</label>
                                    <select className="form-select form-select-sm mt-1">
                                       <option>All Regions</option>
                                       <option>Uttar Pradesh</option>
                                    </select>
                                 </div>
                                 
                                 <div className="mb-2">
                                    <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Crop</label>
                                    <select className="form-select form-select-sm mt-1">
                                       <option>All Crops</option>
                                       {crops.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </select>
                                 </div>
                                 
                                 <div className="mt-4 text-center p-3" style={{ background: '#fff', borderRadius: '8px', border: '1px dashed var(--agri-border)' }}>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', textTransform: 'uppercase' }}>Estimated Reach</div>
                                    <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--agri-primary)' }}>~320</div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>farmers</div>
                                 </div>
                              </div>
                           </div>
                        </div>
                     </div>
                     <div className="modal-footer" style={{ borderTop: '1px solid var(--agri-border-light)' }}>
                        <button type="button" className="btn btn-outline-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                        <button type="button" className="btn btn-primary" onClick={() => { alert('Mock: Broadcast sent successfully'); setShowModal(false); }}>
                           <i className="bi bi-send-fill me-2"></i>Send Broadcast
                        </button>
                     </div>
                  </div>
               </div>
            </div>
         </>
      )}
    </div>
  );
}

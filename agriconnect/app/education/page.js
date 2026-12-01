'use client';

import { useState } from 'react';
import { educationContent, getCropById } from '../lib/mockData';

export default function EducationPage() {
  const [filter, setFilter] = useState('all');

  const filteredContent = educationContent.filter(c => filter === 'all' || c.type === filter);

  return (
    <div>
      <div className="page-header d-flex justify-content-between align-items-start flex-wrap gap-3">
        <div>
          <h1 className="page-title">POP &amp; Education Library</h1>
          <p className="page-subtitle">Package of Practices (POP) and AI-generated video tutorials</p>
        </div>
      </div>

      <div className="nav-tabs-agri mb-4">
         <div className={`nav-tab-item ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All Content</div>
         <div className={`nav-tab-item ${filter === 'video' ? 'active' : ''}`} onClick={() => setFilter('video')}>
            <i className="bi bi-play-circle me-2"></i>Videos
         </div>
         <div className={`nav-tab-item ${filter === 'article' ? 'active' : ''}`} onClick={() => setFilter('article')}>
            <i className="bi bi-file-text me-2"></i>Articles
         </div>
      </div>

      <div className="row g-4">
         {filteredContent.map(content => {
            const crop = getCropById(content.crop_id);
            return (
               <div key={content.id} className="col-md-6 col-lg-4 animate-fade-in">
                  <div className="card h-100" style={{ overflow: 'hidden', border: '1px solid var(--agri-border-light)' }}>
                     {/* Thumbnail Mock */}
                     <div style={{ height: '160px', background: content.type === 'video' ? '#000' : 'var(--agri-primary-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                        {content.type === 'video' ? (
                           <>
                              <i className="bi bi-play-circle text-white" style={{ fontSize: '3rem', opacity: 0.8 }}></i>
                              <div style={{ position: 'absolute', bottom: '8px', right: '8px', background: 'rgba(0,0,0,0.7)', color: '#fff', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px' }}>{content.duration}</div>
                           </>
                        ) : (
                           <i className="bi bi-journal-text" style={{ fontSize: '3rem', color: 'var(--agri-primary)', opacity: 0.5 }}></i>
                        )}
                        <div style={{ position: 'absolute', top: '8px', left: '8px' }}>
                           <span className="badge bg-light text-dark border shadow-sm">{crop?.name}</span>
                        </div>
                     </div>
                     
                     <div className="card-body p-4">
                        <h5 className="fw-bold mb-2" style={{ fontSize: '1.05rem', lineHeight: '1.4' }}>{content.title}</h5>
                        <p style={{ fontSize: '0.85rem', color: 'var(--agri-text-secondary)', marginBottom: '16px' }}>{content.description}</p>
                        
                        <div className="d-flex justify-content-between align-items-center mt-auto" style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>
                           <div className="d-flex align-items-center gap-2">
                              <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#e0e0e0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#757575', fontWeight: 'bold' }}>
                                 {content.author.charAt(0)}
                              </div>
                              {content.author}
                           </div>
                           <div>
                              {content.type === 'video' ? (
                                 <span><i className="bi bi-eye me-1"></i>{content.views}</span>
                              ) : (
                                 <span><i className="bi bi-clock me-1"></i>{content.read_time}</span>
                              )}
                           </div>
                        </div>
                     </div>
                  </div>
               </div>
            )
         })}
      </div>
    </div>
  );
}

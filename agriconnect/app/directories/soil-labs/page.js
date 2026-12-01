'use client';

import GeoDirectory from '../../components/GeoDirectory';
import { soilTestLabs } from '../../lib/mockData';

export default function SoilLabsDirectoryPage() {
  const renderCard = (item) => (
    <div className="card h-100" style={{ boxShadow: 'var(--agri-shadow-sm)' }}>
      <div className="card-body p-4">
         <div className="d-flex justify-content-between align-items-start mb-3">
            <h5 className="fw-bold mb-1" style={{ fontSize: '1.1rem', color: 'var(--agri-text-primary)' }}>{item.name}</h5>
            <span className="badge bg-light text-dark border" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
               <i className="bi bi-geo-alt-fill text-primary me-1"></i>{item.distance_km} km
            </span>
         </div>
         
         <div className="mb-3 d-flex gap-2 flex-wrap">
            <span className={`badge ${item.govt_or_private === 'Govt' ? 'bg-success' : 'bg-primary'}`}>
               {item.govt_or_private} Lab
            </span>
         </div>
         
         <div className="mb-3">
            <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--agri-text-muted)', marginBottom: '4px', fontWeight: 600 }}>Services Offered</div>
            <div className="d-flex flex-wrap gap-1">
               {item.services.map(s => (
                  <span key={s} className="badge bg-light text-dark border" style={{ fontSize: '0.7rem' }}><i className="bi bi-check2 text-success me-1"></i>{s}</span>
               ))}
            </div>
         </div>
         
         <div className="mb-3">
            <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', marginBottom: '2px' }}>Location</div>
            <div style={{ fontSize: '0.85rem' }}>{item.location_desc}</div>
         </div>
         
         <hr style={{ borderColor: 'var(--agri-border-light)' }} />
         
         <div className="d-flex justify-content-between align-items-center">
            <div>
               <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>Contact</div>
               <div style={{ fontSize: '0.85rem', fontWeight: 500 }}><i className="bi bi-person me-1"></i>{item.contact_person}</div>
            </div>
            <a href={`tel:${item.contact_phone}`} className="btn btn-sm btn-outline-primary rounded-circle" style={{ width: '32px', height: '32px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
               <i className="bi bi-telephone-fill"></i>
            </a>
         </div>
      </div>
    </div>
  );

  return (
    <GeoDirectory
      title="Soil Testing Labs"
      subtitle="Locate government and private soil testing facilities for precise nutrient management."
      icon="bi-droplet-half"
      data={soilTestLabs}
      renderCard={renderCard}
    />
  );
}

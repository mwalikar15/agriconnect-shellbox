'use client';

import GeoDirectory from '../../components/GeoDirectory';
import { equipmentProviders } from '../../lib/mockData';

export default function EquipmentDirectoryPage() {
  const renderCard = (item) => (
    <div className="card h-100" style={{ boxShadow: 'var(--agri-shadow-sm)' }}>
      <div className="card-body p-4">
         <div className="d-flex justify-content-between align-items-start mb-3">
            <h5 className="fw-bold mb-1" style={{ fontSize: '1.1rem', color: 'var(--agri-text-primary)' }}>{item.name}</h5>
            <span className="badge bg-light text-dark border" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
               <i className="bi bi-geo-alt-fill text-primary me-1"></i>{item.distance_km} km
            </span>
         </div>
         
         <div className="mb-3">
            <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--agri-text-muted)', marginBottom: '4px', fontWeight: 600 }}>Available Equipment</div>
            <div className="d-flex flex-wrap gap-1">
               {item.equipment_types.map(eq => (
                  <span key={eq} className="badge bg-primary text-white" style={{ fontSize: '0.7rem' }}>{eq}</span>
               ))}
            </div>
         </div>
         
         <div className="mb-3">
            <div style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)', marginBottom: '2px' }}>Location</div>
            <div style={{ fontSize: '0.85rem' }}>{item.location_desc}</div>
         </div>

         <div className="mb-3 p-2" style={{ background: '#FFF3E0', borderRadius: '6px', fontSize: '0.8rem', color: '#E65100' }}>
            <i className="bi bi-info-circle-fill me-2"></i>{item.pricing_notes}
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
      title="Equipment Providers"
      subtitle="Find nearby tractors, harvesters, and advanced equipment like spraying drones for rent."
      icon="bi-truck-front"
      data={equipmentProviders}
      renderCard={renderCard}
    />
  );
}

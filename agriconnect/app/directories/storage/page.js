'use client';

import GeoDirectory from '../../components/GeoDirectory';
import { storageLocations } from '../../lib/mockData';

export default function StorageDirectoryPage() {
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
            <span className="badge bg-info text-white" style={{ textTransform: 'capitalize' }}>
               {item.type.replace('_', ' ')}
            </span>
            {item.commodities_supported.map(c => (
               <span key={c} className="badge bg-light text-secondary border">{c}</span>
            ))}
         </div>
         
         <div className="p-3 mb-3" style={{ background: '#F8F9FA', borderRadius: '8px' }}>
            <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
               <span>Capacity Utilization</span>
               <span>{Math.round((item.current_utilization / item.capacity_tons) * 100)}%</span>
            </div>
            <div className="progress" style={{ height: '6px' }}>
               <div className="progress-bar bg-primary" style={{ width: `${(item.current_utilization / item.capacity_tons) * 100}%` }}></div>
            </div>
            <div className="mt-2 text-end" style={{ fontSize: '0.75rem', color: 'var(--agri-text-muted)' }}>
               {item.capacity_tons - item.current_utilization} tons available
            </div>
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
      title="Post-Harvest Storage Locations"
      subtitle="Find nearby cold storage, warehouses, and silos to reduce post-harvest loss."
      icon="bi-snow"
      data={storageLocations}
      renderCard={renderCard}
    />
  );
}

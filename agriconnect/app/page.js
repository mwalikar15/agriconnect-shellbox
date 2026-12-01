'use client';

import { useAuth } from './lib/AuthContext';
import SystemAdminDashboard from './components/dashboards/SystemAdminDashboard';
import FpoAdminDashboard from './components/dashboards/FpoAdminDashboard';
import FpoDashboard from './components/dashboards/FpoDashboard';
import AgronomistDashboard from './components/dashboards/AgronomistDashboard';
import FarmerDashboard from './components/dashboards/FarmerDashboard';
import DalalDashboard from './components/dashboards/DalalDashboard';

export default function UnifiedDashboard() {
  const { user } = useAuth();
  
  if (!user) {
    return (
      <div className="empty-state" style={{ minHeight: '80vh' }}>
        <div className="spinner-border text-primary" style={{ width: '3rem', height: '3rem' }}></div>
      </div>
    );
  }

  switch (user.role) {
    case 'system_admin':
      return <SystemAdminDashboard />;
    case 'fpo_admin':
      return <FpoAdminDashboard />;
    case 'fpo':
      return <FpoDashboard />;
    case 'agronomist':
      return <AgronomistDashboard />;
    case 'farmer':
      return <FarmerDashboard />;
    case 'aadhatiya':
      return <DalalDashboard />;
    default:
      return (
        <div className="empty-state">
          <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '2rem' }}></i>
          <div className="mt-2">No dashboard available for this role.</div>
        </div>
      );
  }
}

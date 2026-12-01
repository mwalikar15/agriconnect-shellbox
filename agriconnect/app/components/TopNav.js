'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../lib/AuthContext';

const ROLE_COLORS = {
  system_admin: '#1565C0',
  fpo_admin:    '#2E7D32',
  field_agent:  '#6A1B9A',
  aadhatiya:    '#E65100',
  agronomist:   '#00695C',
  farmer:       '#558B2F',
};

const ROLE_LABELS = {
  system_admin: 'System Admin',
  fpo_admin:    'FPO Admin',
  field_agent:  'Field Agent',
  aadhatiya:    'Aadhatiya / Dalal',
  agronomist:   'Agronomist / R&D',
  farmer:       'Farmer',
};

const ROLE_ICONS = {
  system_admin: 'bi-shield-fill-check',
  fpo_admin:    'bi-building-fill',
  field_agent:  'bi-person-badge-fill',
  aadhatiya:    'bi-shop-window',
  agronomist:   'bi-journal-richtext',
  farmer:       'bi-person-lines-fill',
};

export default function TopNav() {
  const pathname = usePathname();
  const router   = useRouter();
  const { user, logout } = useAuth();

  const toggleSidebar = () => {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.toggle('show');
    if (overlay) overlay.classList.toggle('show');
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const role      = user?.role || 'system_admin';
  const roleColor = ROLE_COLORS[role] || '#2E7D32';
  const roleLabel = ROLE_LABELS[role] || 'User';
  const roleIcon  = ROLE_ICONS[role]  || 'bi-person';

  return (
    <>
      <header className="topnav">
        <button
          className="topnav-icon-btn d-lg-none me-2"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
        >
          <i className="bi bi-list" style={{ fontSize: '1.4rem' }}></i>
        </button>

        <div className="topnav-search d-none d-md-block">
          <i className="bi bi-search"></i>
          <input
            type="text"
            className="form-control"
            placeholder="Search farmers, FPOs, produce..."
            id="global-search"
          />
        </div>

        <div className="topnav-actions">
          {/* Role badge */}
          <div className="d-none d-sm-flex align-items-center" style={{
            padding: '5px 12px',
            borderRadius: '20px',
            background: `${roleColor}18`,
            border: `1px solid ${roleColor}33`,
            gap: '6px',
          }}>
            <i className={`bi ${roleIcon}`} style={{ color: roleColor, fontSize: '0.85rem' }} />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: roleColor }}>{roleLabel}</span>
          </div>

          <button className="topnav-icon-btn" title="Notifications">
            <i className="bi bi-bell"></i>
            <span className="badge-dot"></span>
          </button>

          <button className="topnav-icon-btn d-none d-sm-flex" title="Language">
            <i className="bi bi-translate"></i>
          </button>

          <div className="dropdown">
            <div
              className="topnav-avatar"
              role="button"
              data-bs-toggle="dropdown"
              aria-expanded="false"
              id="user-menu-toggle"
              style={{ background: roleColor, cursor: 'pointer' }}
            >
              {user?.initials || 'SA'}
            </div>
            <ul className="dropdown-menu dropdown-menu-end" style={{ borderRadius: '12px', padding: '8px', minWidth: '220px' }}>
              <li>
                <div style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
                  <div style={{ fontWeight: 700 }}>{user?.name || 'System Admin'}</div>
                  <div style={{ color: 'var(--agri-text-muted)', fontSize: '0.75rem', marginTop: '2px' }}>
                    {user?.email || '—'}
                  </div>
                  <div style={{ marginTop: '6px', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 8px', borderRadius: '20px', background: `${roleColor}18`, border: `1px solid ${roleColor}33` }}>
                    <i className={`bi ${roleIcon}`} style={{ color: roleColor, fontSize: '0.7rem' }} />
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, color: roleColor }}>{roleLabel}</span>
                  </div>
                </div>
              </li>
              <li><hr className="dropdown-divider" /></li>
              <li><a className="dropdown-item" href="#" style={{ borderRadius: '8px', fontSize: '0.85rem' }}><i className="bi bi-person me-2"></i>Profile</a></li>
              <li><a className="dropdown-item" href="#" style={{ borderRadius: '8px', fontSize: '0.85rem' }}><i className="bi bi-gear me-2"></i>Settings</a></li>
              <li><hr className="dropdown-divider" /></li>
              <li>
                <button
                  id="logout-btn"
                  className="dropdown-item text-danger"
                  onClick={handleLogout}
                  style={{ borderRadius: '8px', fontSize: '0.85rem', width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  <i className="bi bi-box-arrow-right me-2"></i>Logout
                </button>
              </li>
            </ul>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <div className="mobile-bottom-nav">
        <div className="mobile-bottom-nav-inner">
          <Link href="/" className={`mobile-nav-item ${pathname === '/' ? 'active' : ''}`}>
            <i className="bi bi-grid-1x2-fill"></i>
            Dashboard
          </Link>
          <Link href="/farmers" className={`mobile-nav-item ${pathname.startsWith('/farmers') ? 'active' : ''}`}>
            <i className="bi bi-people-fill"></i>
            Farmers
          </Link>
          <Link href="/fpos" className={`mobile-nav-item ${pathname.startsWith('/fpos') ? 'active' : ''}`}>
            <i className="bi bi-building"></i>
            FPOs
          </Link>
          <Link href="/produce" className={`mobile-nav-item ${pathname.startsWith('/produce') ? 'active' : ''}`}>
            <i className="bi bi-box-seam-fill"></i>
            Produce
          </Link>
          <Link href="/broadcasts" className={`mobile-nav-item ${pathname.startsWith('/broadcasts') ? 'active' : ''}`}>
            <i className="bi bi-megaphone-fill"></i>
            Alerts
          </Link>
        </div>
      </div>
    </>
  );
}

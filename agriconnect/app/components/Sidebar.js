'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../lib/AuthContext';
import { ROLE_NAV } from '../lib/auth';
import BRAND_CONFIG from '../config/branding';

// Full nav definition — filtered per role below
const ALL_NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: 'bi-grid-1x2-fill', section: null },
  { section: 'Farmer Management' },
  { href: '/farmers', label: 'Farmers', icon: 'bi-people-fill', roles: ['system_admin', 'fpo_admin', 'agronomist'] },
  { href: '/farmers/new', label: 'Register Farmer', icon: 'bi-person-plus-fill', roles: ['system_admin', 'fpo_admin'] },
  { section: 'Organisation' },
  { href: '/fpos', label: 'FPOs', icon: 'bi-building', roles: ['system_admin'] },
  { href: '/produce', label: 'Produce Records', icon: 'bi-box-seam-fill' },
  { section: 'Market Linkage' },
  { href: '/directories/storage', label: 'Storage Locations', icon: 'bi-snow' },
  { href: '/directories/equipment', label: 'Equipment Providers', icon: 'bi-truck-front' },
  { href: '/directories/soil-labs', label: 'Soil Testing Labs', icon: 'bi-droplet-half', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist', 'farmer'] },
  { href: '/agro-waste', label: 'Agro-Waste', icon: 'bi-recycle', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist', 'farmer'] },
  { section: 'Communication & R&D' },
  { href: '/advisories', label: 'Pest & Disease Alerts', icon: 'bi-shield-exclamation' },
  { href: '/broadcasts', label: 'Broadcasts', icon: 'bi-megaphone-fill', roles: ['system_admin', 'fpo_admin'] },
  { href: '/support', label: 'Support & Q&A', icon: 'bi-headset', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist', 'farmer'] },
  { section: 'Field Intelligence' },
  { href: '/weather', label: 'Weather Forecast', icon: 'bi-cloud-sun', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist', 'farmer'] },
  { href: '/satellite', label: 'Satellite Monitor', icon: 'bi-bandaid', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist'] },
  { section: 'Knowledge & AI' },
  { href: '/education', label: 'POP & Education', icon: 'bi-journal-richtext' },
  { href: '/pop-library', label: 'POP Library', icon: 'bi-file-earmark-spreadsheet-fill', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist', 'farmer'] },
  { href: '/schemes', label: 'Govt Schemes', icon: 'bi-bank2' },
  { href: '/chatbot', label: 'AI Assistant', icon: 'bi-robot', roles: ['system_admin', 'fpo_admin', 'fpo', 'agronomist', 'farmer'] },
];

const ROLE_COLORS = {
  system_admin: '#1565C0',
  fpo_admin: '#2E7D32',
  fpo: '#6A1B9A',
  aadhatiya: '#E65100',
  agronomist: '#00695C',
  farmer: '#558B2F',
};

const ROLE_LABELS = {
  system_admin: 'System Admin',
  fpo_admin: 'FPO Admin',
  fpo: 'Only FPO',
  aadhatiya: 'Aadhatiya / Dalal',
  agronomist: 'Agronomist / R&D',
  farmer: 'Farmer',
};

function isNavItemVisible(item, role) {
  const allowed = ROLE_NAV[role];
  if (!allowed) return false;
  if (allowed === 'all') return true;
  if (item.roles) return item.roles.includes(role);
  return allowed.includes(item.href);
}

function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (sidebar) sidebar.classList.remove('show');
  if (overlay) overlay.classList.remove('show');
}

export default function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const role = user?.role || 'system_admin';

  // Close sidebar on route change (mobile navigation)
  const handleLinkClick = () => {
    // Only close on mobile viewport
    if (window.innerWidth < 992) {
      closeSidebar();
    }
  };

  // Filter items for this role; hide sections that have no visible children
  const filteredItems = [];
  let pendingSection = null;

  for (const item of ALL_NAV_ITEMS) {
    if (item.section !== undefined && !item.href) {
      pendingSection = item;
    } else {
      if (isNavItemVisible(item, role)) {
        if (pendingSection) {
          filteredItems.push(pendingSection);
          pendingSection = null;
        }
        filteredItems.push(item);
      }
    }
  }

  const roleColor = ROLE_COLORS[role] || '#2E7D32';
  const roleLabel = ROLE_LABELS[role] || 'User';

  return (
    <>
      {/* Backdrop overlay — click to close on mobile */}
      <div
        id="sidebar-overlay"
        className="sidebar-overlay"
        onClick={closeSidebar}
        aria-hidden="true"
      />

      <aside className="sidebar" id="sidebar">
        {/* Sidebar Header with close button on mobile */}
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon">{BRAND_CONFIG.logoIcon}</div>
          <div style={{ flex: 1 }}>
            <div className="sidebar-brand-text">{BRAND_CONFIG.name}</div>
            <div className="sidebar-brand-sub">{BRAND_CONFIG.subtitle}</div>
          </div>
          {/* Close button visible only on mobile */}
          <button
            className="sidebar-close-btn d-lg-none"
            onClick={closeSidebar}
            aria-label="Close sidebar"
          >
            <i className="bi bi-x-lg"></i>
          </button>
        </div>

        {/* Logged-in user badge */}
        {user && (
          <div style={{
            margin: '0 12px 8px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.09)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}>
            <div style={{
              width: '34px', height: '34px', borderRadius: '10px',
              background: roleColor,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.75rem', fontWeight: 700, color: '#fff', flexShrink: 0,
            }}>
              {user.initials}
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.name}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.45)', whiteSpace: 'nowrap' }}>{roleLabel}</div>
            </div>
          </div>
        )}

        <nav className="sidebar-nav">
          {filteredItems.map((item, idx) => {
            if (item.section !== undefined && !item.href) {
              return (
                <div key={idx} className="sidebar-section-label">
                  {item.section}
                </div>
              );
            }

            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleLinkClick}
              >
                <i className={`bi ${item.icon}`}></i>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.35)', marginBottom: '4px' }}>
            COVERAGE
          </div>
          <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.7)' }}>
            {BRAND_CONFIG.coverage}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)', marginTop: '8px' }}>
            {BRAND_CONFIG.version}
          </div>
        </div>
      </aside>
    </>
  );
}

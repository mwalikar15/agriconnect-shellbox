// ============================================================
// AgriConnect MVP — Hardcoded Auth Layer
// Replace with real JWT/OTP auth when backend is ready
// ============================================================

export const USERS = {
  admin: {
    username: 'admin',
    password: 'admin123',
    role: 'system_admin',
    name: 'System Admin',
    email: 'admin@agriconnect.in',
    initials: 'SA',
    fpo_id: null,
    farmer_id: null,
    color: '#1565C0',
    roleLabel: 'System Admin',
    roleDescription: 'Full platform access — manage farmers, FPOs, content, and broadcasts',
  },
  fpo_admin: {
    username: 'fpo_admin',
    password: 'fpo123',
    role: 'fpo_admin',
    name: 'Rajesh Kumar',
    email: 'rajesh@patnakisanfpo.in',
    initials: 'RK',
    fpo_id: 1,
    farmer_id: null,
    color: '#2E7D32',
    roleLabel: 'FPO Admin',
    roleDescription: 'Manage farmers and produce under Patna Kisan FPO',
  },
  fpo: {
    username: 'fpo',
    password: 'fpo123',
    role: 'fpo',
    name: 'Only FPO',
    email: 'contact@onlyfpo.in',
    initials: 'OF',
    fpo_id: null,
    farmer_id: null,
    color: '#6A1B9A',
    roleLabel: 'Only FPO',
    roleDescription: 'Only FPO level views and dashboards',
  },
  dalal: {
    username: 'dalal',
    password: 'dalal123',
    role: 'aadhatiya',
    name: 'Mohan Das',
    email: 'mohan@market.in',
    initials: 'MD',
    fpo_id: null,
    farmer_id: null,
    color: '#E65100',
    roleLabel: 'Aadhatiya / Dalal',
    roleDescription: 'Read-only produce marketplace — crop availability, quantity, location',
  },
  rnd: {
    username: 'rnd',
    password: 'rnd123',
    role: 'agronomist',
    name: 'Dr. Priya Iyer',
    email: 'priya.iyer@agriconnect.in',
    initials: 'PI',
    fpo_id: null,
    farmer_id: null,
    color: '#00695C',
    roleLabel: 'Agronomist / R&D',
    roleDescription: 'Author and manage POP, pest/disease advisories, and education content',
  },
  farmer: {
    username: 'farmer',
    password: 'farmer123',
    role: 'farmer',
    name: 'Ram Prasad Yadav',
    email: null,
    initials: 'RP',
    fpo_id: null,
    farmer_id: null,
    color: '#558B2F',
    roleLabel: 'Farmer',
    roleDescription: 'View your profile, crop seasons, produce records, and advisories',
  },
};

const SESSION_KEY = 'agriconnect_user';

/**
 * Attempt login with username + password.
 * Returns the user object on success, null on failure.
 */
export function login(username, password) {
  const user = USERS[username];
  if (!user || user.password !== password) return null;
  const session = { ...user };
  delete session.password; // never store password in session
  if (typeof window !== 'undefined') {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
  return session;
}

/**
 * Clear the current session.
 */
export function logout() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(SESSION_KEY);
  }
}

/**
 * Returns the current logged-in user (without password), or null.
 */
export function getCurrentUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw);
    if (u.farmer_id === "84dfb9b5-f863-4062-a23a-b1e50840f129") u.farmer_id = null;
    if (u.fpo_id === "cc6503ca-1344-4eae-bc10-49e88d41269d") u.fpo_id = null;
    return u;
  } catch {
    return null;
  }
}

// ---- Role permission helpers ----

/**
 * Returns the nav items visible to a given role.
 * Roles: system_admin | fpo_admin | fpo | aadhatiya | agronomist | farmer
 */
export const ROLE_NAV = {
  system_admin: 'all',
  fpo_admin: ['/', '/farmers', '/farmers/new', '/fpos', '/produce', '/directories/storage', '/directories/equipment', '/directories/soil-labs', '/agro-waste', '/advisories', '/broadcasts', '/education', '/schemes', '/chatbot', '/support', '/pop-library', '/satellite'],
  fpo: ['/', '/farmers', '/farmers/new', '/produce', '/directories/storage', '/directories/equipment', '/directories/soil-labs', '/agro-waste', '/advisories', '/broadcasts', '/education', '/schemes', '/chatbot', '/support', '/pop-library', '/satellite'],
  aadhatiya: ['/produce', '/directories/storage'],
  agronomist: ['/', '/advisories', '/education', '/schemes', '/chatbot', '/farmers', '/support', '/pop-library', '/satellite'],
  farmer: ['/', '/produce', '/directories/storage', '/directories/equipment', '/directories/soil-labs', '/agro-waste', '/advisories', '/education', '/schemes', '/chatbot', '/support', '/pop-library'],
};

export function canAccess(role, path) {
  const allowed = ROLE_NAV[role];
  if (!allowed) return false;
  if (allowed === 'all') return true;
  return allowed.some(p => path === p || (p !== '/' && path.startsWith(p)));
}

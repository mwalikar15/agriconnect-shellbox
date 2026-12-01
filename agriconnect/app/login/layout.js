import BRAND_CONFIG from '../config/branding';

// Blank layout for login page — no sidebar or topnav
export const metadata = {
  title: `Login — ${BRAND_CONFIG.name}`,
  description: `Sign in to ${BRAND_CONFIG.name} ${BRAND_CONFIG.subtitle}`,
};

export default function LoginLayout({ children }) {
  return children;
}

import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './globals.css';
import Sidebar from './components/Sidebar';
import TopNav from './components/TopNav';
import BootstrapClient from './components/BootstrapClient';
import { AuthProvider } from './lib/AuthContext';
import AuthGuard from './components/AuthGuard';
import AppShell from './components/AppShell';
import BRAND_CONFIG from './config/branding';

export const metadata = {
  title: `${BRAND_CONFIG.name} — ${BRAND_CONFIG.subtitle}`,
  description: BRAND_CONFIG.description,
  keywords: BRAND_CONFIG.keywords,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <BootstrapClient />
        <AuthProvider>
          <AuthGuard>
            <AppShell>
              {children}
            </AppShell>
          </AuthGuard>
        </AuthProvider>
      </body>
    </html>
  );
}

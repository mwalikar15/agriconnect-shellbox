'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../lib/AuthContext';
import BRAND_CONFIG from '../config/branding';

/**
 * Redirects unauthenticated users to /login.
 * Renders nothing (or a spinner) while checking session.
 */
export default function AuthGuard({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !isAuthenticated && !/\/login\/?$/.test(pathname)) {
      router.replace('/login');
    }
  }, [loading, isAuthenticated, pathname, router]);

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #0d2b14 0%, #1a4a28 100%)',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '16px' }}>{BRAND_CONFIG.logoIcon}</div>
          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.9rem' }}>Loading {BRAND_CONFIG.name}…</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && !/\/login\/?$/.test(pathname)) {
    return null; // Redirect in progress
  }

  return children;
}

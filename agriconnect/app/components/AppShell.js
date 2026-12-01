'use client';

import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import TopNav from './TopNav';

/**
 * AppShell — renders the sidebar + topnav layout for authenticated pages.
 * On /login it renders children only (blank).
 */
export default function AppShell({ children }) {
  const pathname = usePathname();

  if (/\/login\/?$/.test(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopNav />
        <main className="page-content">
          {children}
        </main>
      </div>
    </div>
  );
}

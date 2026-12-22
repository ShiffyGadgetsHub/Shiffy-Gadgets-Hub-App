import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import ToastContainer from '../ui/ToastContainer';
import { useUIStore } from '../../store/uiStore';
import { useBasePath } from '../../lib/useBasePath';
import WelcomeTour from '../../tour/WelcomeTour';
import { useTourStore } from '../../tour/tourStore';
import { useAppManifest } from '../../lib/appManifest';
import { useAuthStore } from '../../store/authStore';
import IdleLogout from './IdleLogout';

export default function AppLayout() {
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const mobileOpen = useUIStore((s) => s.mobileNavOpen);
  const setMobileOpen = useUIStore((s) => s.setMobileNavOpen);
  const base = useBasePath();
  const { pathname } = useLocation();
  const onDashboard = pathname === base || pathname === `${base}/`;
  const offerWelcome = useTourStore((s) => s.offerWelcome);
  useAppManifest(base === '/staff' ? 'staff' : 'admin');
  // Auto sign-out after inactivity is for admins on the admin pages only.
  const isAdmin = useAuthStore((s) => s.currentUser()?.role === 'admin');
  const idleLogout = base === '/admin' && isAdmin;

  // First visit to the dashboard on this browser → welcome popup.
  useEffect(() => {
    if (!onDashboard) return;
    const t = window.setTimeout(offerWelcome, 400);
    return () => window.clearTimeout(t);
  }, [onDashboard, offerWelcome]);

  return (
    <div className="flex h-screen overflow-hidden bg-surface">
      <ToastContainer />
      <WelcomeTour />
      {idleLogout && <IdleLogout />}
      <aside
        className={`hidden shrink-0 border-r border-line transition-all duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <Sidebar collapsed={collapsed} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-line shadow-popover">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMobileNav={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

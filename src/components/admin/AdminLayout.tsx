import React from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  FileSpreadsheet,
  LayoutDashboard,
  Package,
  Store,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { useStore } from '@/src/context/StoreContext';
import { cn } from '@/src/lib/utils';

const ADMIN_NAV = [
  { label: 'Overview', to: '/operator', icon: LayoutDashboard, exact: true },
  { label: 'Products & Fitment', to: '/operator/products', icon: Package, exact: false },
  { label: 'Bulk CSV Import', to: '/operator/import', icon: FileSpreadsheet, exact: false },
  { label: 'Orders & Core Returns', to: '/operator/orders', icon: ClipboardList, exact: false },
];

export function AdminLayout({
  legacyAdminRoute = false,
}: {
  legacyAdminRoute?: boolean;
}): React.ReactElement {
  const { session, isLoadingSession, signOut } = useStore();
  const location = useLocation();
  const navigate = useNavigate();

  if (isLoadingSession) {
    return <div className="min-h-[calc(100vh-4rem)] bg-slate-50" />;
  }

  // Legacy /admin path always redirects non-admins silently to /
  if (legacyAdminRoute) {
    return <Navigate to={session.role === 'admin' ? '/operator' : '/'} replace />;
  }

  // Protected /operator/* routes: unauthenticated -> /operator/login; non-admin -> silent /
  if (!session.userId) {
    return <Navigate to="/operator/login" replace />;
  }

  if (session.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  const currentNav = ADMIN_NAV.find((item) =>
    item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  const handleSignOut = async (): Promise<void> => {
    await signOut();
    navigate('/', { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1440px] flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full border-b border-slate-200 bg-white lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <p className="text-xs font-mono text-slate-500">OPERATIONS</p>
              <p className="font-display text-sm font-bold text-slate-900">Admin Console</p>
            </div>
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <Store className="h-3.5 w-3.5" />
              <span>Store</span>
            </Link>
          </div>

          <nav className="flex flex-row gap-1 overflow-x-auto lg:flex-col">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? location.pathname === item.to || location.pathname === '/operator/dashboard'
                : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors',
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:block border-t border-slate-200 pt-4 space-y-3">
            {session.email && (
              <div className="text-xs text-slate-500 truncate">{session.email}</div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={() => void handleSignOut()}
            >
              Exit Admin Session
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 bg-slate-50 p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="text-xs font-medium text-slate-500">
            <span>Operator</span>
            <span className="mx-2">/</span>
            <span className="text-slate-900 font-semibold">{currentNav?.label ?? 'Overview'}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/operator/products">Manage Catalog</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/operator/orders">Fulfill Orders</Link>
            </Button>
          </div>
        </div>

        <Outlet />
      </main>
    </div>
  );
}

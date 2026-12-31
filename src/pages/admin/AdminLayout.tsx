import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Boxes,
  ExternalLink,
  FileSpreadsheet,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';

const SIDEBAR_LINKS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Product Management', icon: Boxes },
  { to: '/admin/pricing', label: 'Product Price Management', icon: IndianRupee },
  { to: '/admin/quotations', label: 'Quotations', icon: FileSpreadsheet },
  { to: '/admin/enquiries', label: 'Customer Enquiries', icon: MessageSquareText },
  { to: '/admin/settings', label: 'Company Settings', icon: Settings },
];

export function AdminLayout() {
  const { adminProfile, user, signOut } = useAuth();
  const { company } = useAppData();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  async function handleLogout() {
    await signOut();
    navigate('/admin/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen bg-steel-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-navy-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-navy-800 bg-navy-950 text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Link to="/admin" onClick={() => setSidebarOpen(false)}>
            <BrandLogo variant="light" />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-steel-300 hover:bg-navy-800 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-4 flex-1 space-y-1 px-3" aria-label="Admin sidebar">
          {SIDEBAR_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'text-steel-300 hover:bg-navy-900 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 p-4">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-steel-200 transition hover:bg-navy-900 hover:text-white"
          >
            <span>Open Public Website</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <div className="rounded-lg bg-navy-900/80 px-3.5 py-2.5 text-xs">
            <div className="truncate font-semibold text-white">
              {adminProfile?.full_name || 'Administrator'}
            </div>
            <div className="truncate text-steel-400">{adminProfile?.email || user?.email}</div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600/15 px-3.5 py-2.5 text-xs font-semibold text-red-300 ring-1 ring-red-500/30 transition hover:bg-red-600 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-steel-200 bg-white px-4 py-3.5 shadow-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md border border-steel-300 p-2 text-navy-900 hover:bg-steel-50 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-600">
                {company.company_name}
              </span>
              <h1 className="font-display text-xl font-bold uppercase text-navy-900 sm:text-2xl">
                Manufacturing &amp; Quotation Admin
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold uppercase text-navy-800 ring-1 ring-navy-700/15 sm:inline-flex">
              Role: {adminProfile?.role ?? 'admin'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Calculator,
  Database,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { FloatingQuoteBar } from './FloatingQuoteBar';
import { SupabaseSetupModal } from './SupabaseSetupModal';
import { useAppData } from '../context/AppDataContext';
import { useQuoteCart } from '../context/QuoteCartContext';
import { RUNNING_METER_NOTE } from '../lib/pdf';
import { telLink, whatsappLink } from '../lib/whatsapp';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About Us' },
  { to: '/products', label: 'Products' },
  { to: '/manufacturing', label: 'Manufacturing' },
  { to: '/calculator', label: 'Price Calculator' },
  { to: '/contact', label: 'Contact Us' },
];

export function PublicLayout() {
  const { company, connectionState, error, openSetupModal } = useAppData();
  const { lines } = useQuoteCart();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setMobileOpen(false);
  }, [pathname]);

  const quoteCount = lines.length;

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Honest Supabase Connection Notice (only when credentials are missing or connection errored) */}
      {connectionState === 'unconfigured' && (
        <div className="border-b border-amber-500/30 bg-amber-950 px-4 py-2 text-xs text-amber-100">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Database className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                <strong>Supabase Not Connected:</strong> Viewing initial seeded product &amp; rate specifications in
                read-only mode. Configure <code className="font-mono text-amber-200">.env.local</code> to enable live
                database persistence and Admin Login.
              </span>
            </span>
            <button
              type="button"
              onClick={openSetupModal}
              className="rounded bg-amber-400/20 px-2.5 py-1 font-semibold text-amber-200 ring-1 ring-amber-400/40 transition hover:bg-amber-400/30"
            >
              Setup Instructions
            </button>
          </div>
        </div>
      )}

      {connectionState === 'error' && error && (
        <div className="border-b border-red-500/30 bg-red-950 px-4 py-2 text-xs text-red-100">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
              <span>
                <strong>Database Connection Error:</strong> {error}
              </span>
            </span>
            <button
              type="button"
              onClick={openSetupModal}
              className="rounded bg-red-400/20 px-2.5 py-1 font-semibold text-red-200 ring-1 ring-red-400/40"
            >
              Check Configuration
            </button>
          </div>
        </div>
      )}

      {/* Top Industrial Contact Strip */}
      <div className="border-b border-navy-800 bg-navy-950 px-4 py-2 text-xs text-steel-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <span className="h-2 w-2 rounded-full bg-accent-500" />
              Perforated Cable Tray Manufacturer
            </span>
            <span className="hidden text-steel-500 sm:inline">|</span>
            <span className="hidden text-steel-300 md:inline">{RUNNING_METER_NOTE}</span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href={telLink(company.phone)}
              className="inline-flex items-center gap-1.5 font-medium text-steel-200 transition hover:text-accent-400"
            >
              <Phone className="h-3.5 w-3.5 text-accent-400" />
              <span>{company.phone}</span>
            </a>
            <a
              href={whatsappLink(
                company.whatsapp_number,
                `Hello ${company.company_name}, I would like to enquire about perforated cable trays.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-emerald-300 transition hover:text-emerald-200"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Sticky Main Navigation */}
      <header className="sticky top-0 z-30 border-b border-steel-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Primeline Trays Home">
            <BrandLogo variant="dark" />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative rounded-md px-3.5 py-2 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-navy-50 text-navy-900 after:absolute after:inset-x-3 after:bottom-0.5 after:h-0.5 after:bg-accent-500'
                      : 'text-steel-700 hover:bg-steel-50 hover:text-navy-900'
                  }`
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  {item.label}
                  {item.to === '/calculator' && quoteCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent-500 px-1.5 text-[11px] font-bold text-white">
                      {quoteCount}
                    </span>
                  )}
                </span>
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <Link to="/calculator" className="btn-primary">
              <Calculator className="h-4 w-4" />
              <span>Get a Quote</span>
              {quoteCount > 0 && (
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">{quoteCount}</span>
              )}
            </Link>
          </div>

          {/* Mobile controls */}
          <div className="flex items-center gap-2 lg:hidden">
            <Link
              to="/calculator"
              className="inline-flex items-center gap-1.5 rounded-md bg-accent-500 px-3 py-2 text-xs font-semibold text-white"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Quote{quoteCount > 0 ? ` (${quoteCount})` : ''}</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="inline-flex items-center justify-center rounded-md border border-steel-300 p-2 text-navy-900 hover:bg-steel-50"
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-steel-200 bg-white px-4 pb-5 pt-3 shadow-lg lg:hidden">
            <nav className="flex flex-col space-y-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-semibold ${
                      isActive ? 'bg-navy-900 text-white' : 'text-navy-900 hover:bg-steel-50'
                    }`
                  }
                >
                  <span>{item.label}</span>
                  {item.to === '/calculator' && quoteCount > 0 && (
                    <span className="rounded-full bg-accent-500 px-2 py-0.5 text-xs font-bold text-white">
                      {quoteCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-steel-200 pt-4">
              <a href={telLink(company.phone)} className="btn-outline text-xs">
                <Phone className="h-3.5 w-3.5" />
                Call Now
              </a>
              <a
                href={whatsappLink(
                  company.whatsapp_number,
                  `Hello ${company.company_name}, I would like to enquire about perforated cable trays.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Active Route */}
      <main className="flex-1">
        <Outlet />
      </main>

      <FloatingQuoteBar />
      <SupabaseSetupModal />

      {/* Corporate Industrial Footer */}
      <footer className="border-t border-navy-800 bg-navy-950 text-steel-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-4">
              <BrandLogo variant="light" />
              <p className="text-sm leading-relaxed text-steel-300">
                {company.company_name} specializes in manufacturing perforated cable trays and metal sheet products in
                multiple dimensions and material thicknesses for industrial cable management applications.
              </p>
              <div className="rounded-lg border border-white/10 bg-navy-900/80 p-3 text-xs">
                <div className="font-semibold text-white">Product-Wise Quotation Estimates</div>
                <div className="mt-1 text-[11px] text-steel-300">{RUNNING_METER_NOTE}</div>
              </div>
            </div>

            <div>
              <h3 className="font-display text-base font-bold uppercase tracking-wider text-white">Navigation</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {NAV_ITEMS.map((item) => (
                  <li key={item.to}>
                    <Link to={item.to} className="transition hover:text-accent-400">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-display text-base font-bold uppercase tracking-wider text-white">
                Perforated Cable Trays
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/products?height=50" className="transition hover:text-accent-400">
                    50 mm Height Series (50 – 1000 mm Widths)
                  </Link>
                </li>
                <li>
                  <Link to="/products?height=75" className="transition hover:text-accent-400">
                    75 mm Height Series (75 – 1000 mm Widths)
                  </Link>
                </li>
                <li>
                  <Link to="/products?height=100" className="transition hover:text-accent-400">
                    100 mm Height Series (100 – 1000 mm Widths)
                  </Link>
                </li>
                <li className="pt-1 text-xs text-steel-400">Available Thicknesses: 1.8 mm &amp; 2 mm</li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-base font-bold uppercase tracking-wider text-white">Direct Contact</h3>
              <ul className="mt-4 space-y-3 text-sm">
                <li>
                  <a href={telLink(company.phone)} className="inline-flex items-center gap-2.5 hover:text-accent-400">
                    <Phone className="h-4 w-4 shrink-0 text-accent-400" />
                    <span>{company.phone}</span>
                  </a>
                </li>
                <li>
                  <a
                    href={whatsappLink(
                      company.whatsapp_number,
                      `Hello ${company.company_name}, I would like a quotation for perforated cable trays.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 hover:text-emerald-300"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>WhatsApp: {company.whatsapp_number}</span>
                  </a>
                </li>
                {company.email && (
                  <li>
                    <a
                      href={`mailto:${company.email}`}
                      className="inline-flex items-center gap-2.5 hover:text-accent-400"
                    >
                      <Mail className="h-4 w-4 shrink-0 text-accent-400" />
                      <span>{company.email}</span>
                    </a>
                  </li>
                )}
                {company.address && (
                  <li className="flex items-start gap-2.5 text-steel-300">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />
                    <span>{company.address}</span>
                  </li>
                )}
              </ul>
              <div className="mt-5 flex flex-wrap gap-2">
                <a href={telLink(company.phone)} className="btn-primary py-2 text-xs">
                  <Phone className="h-3.5 w-3.5" />
                  Call Now
                </a>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center rounded-md border border-white/20 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
                >
                  Send Enquiry
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-steel-400 sm:flex-row">
            <p>
              &copy; {new Date().getFullYear()} {company.company_name}. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <span>Perforated Cable Tray Manufacturing</span>
              <span className="text-steel-600">|</span>
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 text-steel-400 transition hover:text-white"
              >
                <Lock className="h-3 w-3" />
                Admin Portal
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

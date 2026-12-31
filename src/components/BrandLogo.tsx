import { useAppData } from '../context/AppDataContext';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function BrandLogo({ variant = 'dark', compact = false }: BrandLogoProps) {
  const { company } = useAppData();
  const isLightText = variant === 'light';

  return (
    <div className="inline-flex items-center gap-3">
      {company.logo_url ? (
        <img
          src={company.logo_url}
          alt={company.company_name}
          className="h-10 w-auto max-w-[140px] rounded bg-white/95 object-contain p-1 shadow-sm"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-navy-900 ring-1 ring-accent-500/70 shadow-sm"
        >
          <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none">
            <path d="M6 10H11V27H29V10H34V31H6V10Z" fill="#d9dee5" />
            <path d="M4.5 10H12.5V13H4.5V10ZM27.5 10H35.5V13H27.5V10Z" fill="#f26b1d" />
            <rect x="13" y="21.5" width="3.5" height="2.2" rx="1.1" fill="#f26b1d" />
            <rect x="18.25" y="21.5" width="3.5" height="2.2" rx="1.1" fill="#f26b1d" />
            <rect x="23.5" y="21.5" width="3.5" height="2.2" rx="1.1" fill="#f26b1d" />
            <rect x="13" y="16.5" width="3.5" height="2.2" rx="1.1" fill="#7898cc" />
            <rect x="18.25" y="16.5" width="3.5" height="2.2" rx="1.1" fill="#7898cc" />
            <rect x="23.5" y="16.5" width="3.5" height="2.2" rx="1.1" fill="#7898cc" />
          </svg>
        </span>
      )}

      {!compact && (
        <div className="leading-none">
          <div
            className={`font-display text-xl font-extrabold uppercase tracking-wider sm:text-2xl ${
              isLightText ? 'text-white' : 'text-navy-900'
            }`}
          >
            {company.company_name || 'PRIMELINE TRAYS'}
          </div>
          <div
            className={`mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] ${
              isLightText ? 'text-steel-300' : 'text-steel-600'
            }`}
          >
            Perforated Cable Trays
          </div>
        </div>
      )}
    </div>
  );
}

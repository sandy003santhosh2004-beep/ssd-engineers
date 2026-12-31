import { IndianRupee, Info } from 'lucide-react';
import { RUNNING_METER_NOTE } from '../lib/pdf';

interface RateBannerProps {
  compact?: boolean;
}

export function RateBanner({ compact = false }: RateBannerProps) {
  return (
    <div className="rounded-xl border border-navy-800 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 p-4 text-white shadow-card sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-500/20 text-accent-400 ring-1 ring-accent-500/40">
            <IndianRupee className="h-5 w-5" />
          </span>
          <div>
            <div className="font-display text-2xl font-bold uppercase tracking-wide text-white sm:text-3xl">
              Product-Wise Independent Pricing
            </div>
            <p className="mt-0.5 text-xs text-steel-200 sm:text-sm">{RUNNING_METER_NOTE}</p>
          </div>
        </div>

        {!compact && (
          <div className="flex items-start gap-2 rounded-lg bg-white/5 px-3.5 py-2.5 text-xs text-steel-200 ring-1 ring-white/10 lg:max-w-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />
            <span>
              Each product uses its own price per kg:{' '}
              <strong className="text-white">Weight (kg) × Product&apos;s Price per kg</strong>.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

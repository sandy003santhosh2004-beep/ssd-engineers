import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Calculator, FileText } from 'lucide-react';
import { useQuoteCart } from '../context/QuoteCartContext';
import { formatINR, formatWeight } from '../lib/format';

export function FloatingQuoteBar() {
  const { lines, totals } = useQuoteCart();
  const { pathname } = useLocation();

  if (lines.length === 0 || pathname === '/calculator' || pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-accent-500/40 bg-navy-950/95 px-4 py-3 text-white shadow-2xl backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-500 text-white">
            <Calculator className="h-4 w-4" />
          </span>
          <div className="text-xs sm:text-sm">
            <span className="font-semibold text-white">
              {lines.length} {lines.length === 1 ? 'Product' : 'Products'} in Quotation
            </span>
            <span className="mx-2 text-steel-400">|</span>
            <span className="text-steel-200">Total Weight: {formatWeight(totals.totalWeightKg)} kg</span>
            <span className="mx-2 text-steel-400">|</span>
            <span className="font-bold text-accent-400">Est. {formatINR(totals.grandTotal)}</span>
          </div>
        </div>

        <Link to="/calculator" className="btn-primary w-full sm:w-auto">
          <FileText className="h-4 w-4" />
          Review Estimate &amp; PDF
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

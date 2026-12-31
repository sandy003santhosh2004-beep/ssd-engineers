import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CustomerDetails, Product, QuoteLine } from '../types';
import { quoteTotals, roundWeight, type QuoteTotals } from '../lib/quote';
import { useAppData } from './AppDataContext';

const CART_STORAGE_KEY = 'primeline_trays_quote_cart_v1';
const CUSTOMER_STORAGE_KEY = 'primeline_trays_customer_v1';

interface StoredLine {
  productCode: string;
  productId: string;
  weightKg: number;
}

interface QuoteCartContextValue {
  lines: QuoteLine[];
  totals: QuoteTotals;
  customer: CustomerDetails;
  setCustomer: (patch: Partial<CustomerDetails>) => void;
  addOrUpdateLine: (product: Product, weightKg: number, mode?: 'add' | 'set') => void;
  removeLine: (productId: string) => void;
  clearLines: () => void;
  getLineWeight: (productId: string) => number | null;
}

const DEFAULT_CUSTOMER: CustomerDetails = {
  name: '',
  phone: '',
  email: '',
  company: '',
  notes: '',
};

const QuoteCartContext = createContext<QuoteCartContextValue | null>(null);

function readStoredLines(): StoredLine[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x) => x && typeof x.productCode === 'string' && typeof x.weightKg === 'number' && x.weightKg > 0,
    );
  } catch {
    return [];
  }
}

function readStoredCustomer(): CustomerDetails {
  try {
    const raw = localStorage.getItem(CUSTOMER_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOMER;
    const p = JSON.parse(raw) as Partial<CustomerDetails>;
    return {
      name: typeof p.name === 'string' ? p.name : '',
      phone: typeof p.phone === 'string' ? p.phone : '',
      email: typeof p.email === 'string' ? p.email : '',
      company: typeof p.company === 'string' ? p.company : '',
      notes: typeof p.notes === 'string' ? p.notes : '',
    };
  } catch {
    return DEFAULT_CUSTOMER;
  }
}

export function QuoteCartProvider({ children }: { children: ReactNode }) {
  const { products } = useAppData();
  const [stored, setStored] = useState<StoredLine[]>(() => readStoredLines());
  const [customer, setCustomerState] = useState<CustomerDetails>(() => readStoredCustomer());

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // ignore storage quota errors
    }
  }, [stored]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customer));
    } catch {
      // ignore storage quota errors
    }
  }, [customer]);

  // Match stored entries against the currently loaded active products (by ID first, then product_code)
  const lines = useMemo<QuoteLine[]>(() => {
    if (products.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const byCode = new Map(products.map((p) => [p.product_code, p]));
    const resolved: QuoteLine[] = [];
    for (const item of stored) {
      const product = byId.get(item.productId) ?? byCode.get(item.productCode);
      if (
        product &&
        product.is_active &&
        product.availability !== 'out_of_stock' &&
        product.price_per_kg !== null &&
        product.price_per_kg > 0
      ) {
        resolved.push({ product, weightKg: roundWeight(item.weightKg) });
      }
    }
    return resolved;
  }, [products, stored]);

  const totals = useMemo(() => quoteTotals(lines), [lines]);

  const addOrUpdateLine = useCallback((product: Product, weightKg: number, mode: 'add' | 'set' = 'set') => {
    if (product.price_per_kg === null || !(product.price_per_kg > 0)) return;
    const clean = roundWeight(weightKg);
    if (!(clean > 0)) return;
    setStored((prev) => {
      const idx = prev.findIndex((x) => x.productId === product.id || x.productCode === product.product_code);
      if (idx === -1) {
        return [...prev, { productId: product.id, productCode: product.product_code, weightKg: clean }];
      }
      const next = [...prev];
      const combined = mode === 'add' ? roundWeight(next[idx].weightKg + clean) : clean;
      next[idx] = { productId: product.id, productCode: product.product_code, weightKg: combined };
      return next;
    });
  }, []);

  const removeLine = useCallback((productId: string) => {
    setStored((prev) => prev.filter((x) => x.productId !== productId));
  }, []);

  const clearLines = useCallback(() => {
    setStored([]);
  }, []);

  const getLineWeight = useCallback(
    (productId: string): number | null => {
      const found = lines.find((l) => l.product.id === productId);
      return found ? found.weightKg : null;
    },
    [lines],
  );

  const setCustomer = useCallback((patch: Partial<CustomerDetails>) => {
    setCustomerState((prev) => ({ ...prev, ...patch }));
  }, []);

  const value = useMemo<QuoteCartContextValue>(
    () => ({
      lines,
      totals,
      customer,
      setCustomer,
      addOrUpdateLine,
      removeLine,
      clearLines,
      getLineWeight,
    }),
    [lines, totals, customer, setCustomer, addOrUpdateLine, removeLine, clearLines, getLineWeight],
  );

  return <QuoteCartContext.Provider value={value}>{children}</QuoteCartContext.Provider>;
}

export function useQuoteCart(): QuoteCartContextValue {
  const ctx = useContext(QuoteCartContext);
  if (!ctx) throw new Error('useQuoteCart must be used inside QuoteCartProvider');
  return ctx;
}

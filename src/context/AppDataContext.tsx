import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CompanySettings, Product } from '../types';
import { fetchActiveProducts, fetchCompanySettings } from '../lib/api';
import { errorMessage, isSupabaseConfigured } from '../lib/supabase';
import { buildSeedSpecificationProducts, INITIAL_COMPANY } from '../lib/seedSpec';

export type DataConnectionState = 'connected' | 'unconfigured' | 'loading' | 'error';

interface AppDataContextValue {
  products: Product[];
  company: CompanySettings;
  loading: boolean;
  error: string | null;
  connectionState: DataConnectionState;
  isLiveDatabase: boolean;
  setupModalOpen: boolean;
  openSetupModal: () => void;
  closeSetupModal: () => void;
  refreshPublicData: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const seedProducts = useMemo(() => buildSeedSpecificationProducts(), []);
  const [products, setProducts] = useState<Product[]>(() => (isSupabaseConfigured ? [] : seedProducts));
  const [company, setCompany] = useState<CompanySettings>(INITIAL_COMPANY);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<DataConnectionState>(
    isSupabaseConfigured ? 'loading' : 'unconfigured',
  );
  const [setupModalOpen, setSetupModalOpen] = useState(false);

  const refreshPublicData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setProducts(seedProducts);
      setCompany(INITIAL_COMPANY);
      setConnectionState('unconfigured');
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [dbProducts, dbCompany] = await Promise.all([
        fetchActiveProducts(),
        fetchCompanySettings(),
      ]);
      setProducts(dbProducts);
      if (dbCompany) setCompany(dbCompany);
      setConnectionState('connected');
    } catch (err) {
      setError(errorMessage(err, 'Failed to load catalogue and settings from Supabase.'));
      setConnectionState('error');
    } finally {
      setLoading(false);
    }
  }, [seedProducts]);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  const value = useMemo<AppDataContextValue>(
    () => ({
      products,
      company,
      loading,
      error,
      connectionState,
      isLiveDatabase: connectionState === 'connected',
      setupModalOpen,
      openSetupModal: () => setSetupModalOpen(true),
      closeSetupModal: () => setSetupModalOpen(false),
      refreshPublicData,
    }),
    [products, company, loading, error, connectionState, setupModalOpen, refreshPublicData],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}

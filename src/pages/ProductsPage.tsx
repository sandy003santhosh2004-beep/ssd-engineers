import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, Calculator, Filter, Layers, RotateCcw, Search } from 'lucide-react';
import type { Availability } from '../types';
import { useAppData } from '../context/AppDataContext';
import { ProductCard } from '../components/ProductCard';
import { RateBanner } from '../components/RateBanner';
import {
  filterProducts,
  groupByHeight,
  groupByHeightAndThickness,
  uniqueSorted,
  type CatalogueFilters,
} from '../lib/catalogue';
import { AVAILABILITY_LABELS, formatThickness } from '../lib/format';
import { getHeightCategoryImage } from '../lib/seedSpec';

export function ProductsPage() {
  const { products, loading } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();
  const browserRef = useRef<HTMLDivElement | null>(null);

  const categories = useMemo(() => groupByHeight(products), [products]);
  const allThicknesses = useMemo(() => uniqueSorted(products.map((p) => Number(p.thickness_mm))), [products]);
  const availableStatuses = useMemo(
    () => [...new Set(products.map((p) => p.availability))] as Availability[],
    [products],
  );

  // Derive initial height selection from URL ?height=50 or default to the first height category (e.g. 50 mm)
  const initialHeightParam = Number(searchParams.get('height'));
  const defaultHeight = categories[0]?.height ?? 50;
  const defaultThickness = allThicknesses[0] ?? 1.8;

  const [selectedHeight, setSelectedHeight] = useState<number | 'all'>(() =>
    Number.isFinite(initialHeightParam) && initialHeightParam > 0 ? initialHeightParam : defaultHeight,
  );
  const [selectedThickness, setSelectedThickness] = useState<number | 'all'>(defaultThickness);
  const [widthSearch, setWidthSearch] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<Availability | 'all'>('all');

  // Sync if URL query ?height=... changes externally (e.g. from footer or homepage category link)
  useEffect(() => {
    const paramH = Number(searchParams.get('height'));
    if (Number.isFinite(paramH) && paramH > 0 && categories.some((c) => c.height === paramH)) {
      setSelectedHeight(paramH);
    } else if (
      selectedHeight !== 'all' &&
      categories.length > 0 &&
      !categories.some((c) => c.height === selectedHeight)
    ) {
      setSelectedHeight(categories[0].height);
    }
  }, [searchParams, categories, selectedHeight]);

  // Ensure selectedThickness stays valid if products load dynamically
  useEffect(() => {
    if (
      selectedThickness !== 'all' &&
      allThicknesses.length > 0 &&
      !allThicknesses.includes(selectedThickness)
    ) {
      setSelectedThickness(allThicknesses[0]);
    }
  }, [allThicknesses, selectedThickness]);

  const filters: CatalogueFilters = useMemo(
    () => ({
      height: selectedHeight,
      thickness: selectedThickness,
      width: widthSearch,
      availability: availabilityFilter,
    }),
    [selectedHeight, selectedThickness, widthSearch, availabilityFilter],
  );

  const filteredProducts = useMemo(() => filterProducts(products, filters), [products, filters]);
  const groupedSections = useMemo(() => groupByHeightAndThickness(filteredProducts), [filteredProducts]);

  const activeCategory = useMemo(
    () => (selectedHeight === 'all' ? null : categories.find((c) => c.height === selectedHeight) ?? null),
    [categories, selectedHeight],
  );

  const categoryThicknesses = activeCategory ? activeCategory.thicknesses : allThicknesses;

  const hasCustomFilter =
    selectedHeight === 'all' ||
    selectedThickness === 'all' ||
    widthSearch.trim() !== '' ||
    availabilityFilter !== 'all' ||
    selectedHeight !== defaultHeight ||
    selectedThickness !== defaultThickness;

  function handleSelectCategoryCard(height: number) {
    setSelectedHeight(height);
    const cat = categories.find((c) => c.height === height);
    if (cat && (selectedThickness === 'all' || !cat.thicknesses.includes(selectedThickness))) {
      setSelectedThickness(cat.thicknesses[0] ?? defaultThickness);
    }
    setSearchParams({ height: String(height) }, { replace: true });
    browserRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleResetFilters() {
    const resetH = categories[0]?.height ?? 50;
    const resetT = categories[0]?.thicknesses[0] ?? allThicknesses[0] ?? 1.8;
    setSelectedHeight(resetH);
    setSelectedThickness(resetT);
    setWidthSearch('');
    setAvailabilityFilter('all');
    setSearchParams({}, { replace: true });
  }

  return (
    <div className="pb-20">
      {/* Header */}
      <section className="relative overflow-hidden bg-navy-950 py-14 text-white sm:py-16">
        <div className="industrial-grid-bg absolute inset-0" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-accent-500/40 bg-accent-500/15 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-accent-300">
                Perforated Cable Trays
              </span>
              <h1 className="mt-3 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">
                EXPLORE OUR CABLE TRAY RANGE
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-steel-200 sm:text-base">
                Select a side-rail height category below, choose 1.8 mm or 2 mm thickness, enter your required weight in
                kg, and add configurations directly to your quotation.
              </p>
            </div>
            <Link to="/calculator" className="btn-primary shrink-0">
              <Calculator className="h-4 w-4" />
              <span>Open Price Calculator</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-10 px-4 pt-8 sm:px-6 lg:px-8">
        {/* Live Material Rate Banner */}
        <RateBanner />

        {/* HEIGHT CATEGORY CARDS (dynamically supports 3 current heights + any future height added via Admin) */}
        <section aria-labelledby="height-categories-heading">
          <div className="flex items-center justify-between">
            <h2
              id="height-categories-heading"
              className="font-display text-2xl font-bold uppercase tracking-wide text-navy-900"
            >
              Height Categories ({categories.length})
            </h2>
            <span className="text-xs font-medium text-steel-500">
              {products.length} Active Configurations
            </span>
          </div>

          <div className="mt-5 grid gap-6 md:grid-cols-3">
            {categories.map((cat) => {
              const isSelected = selectedHeight === cat.height;
              return (
                <div
                  key={cat.height}
                  className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition duration-200 ${
                    isSelected
                      ? 'border-accent-500 ring-2 ring-accent-500/30 shadow-lift'
                      : 'border-steel-200 shadow-card hover:-translate-y-0.5 hover:border-navy-700/40'
                  }`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-steel-100">
                    <img
                      src={getHeightCategoryImage(cat.height)}
                      alt={`Perforated cable tray ${cat.height} mm height`}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
                      <span className="rounded-md bg-navy-950/90 px-3 py-1 font-display text-lg font-bold uppercase tracking-wider text-white ring-1 ring-accent-500/60">
                        {cat.height} MM HEIGHT
                      </span>
                      {isSelected && (
                        <span className="rounded-md bg-accent-500 px-2.5 py-1 text-xs font-bold uppercase text-white">
                          Selected
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="font-display text-2xl font-bold uppercase text-navy-900">
                        Height: {cat.height} mm
                      </h3>
                      <p className="mt-1 text-xs text-steel-600">
                        Width range: {cat.widths[0]} mm – {cat.widths[cat.widths.length - 1]} mm
                      </p>

                      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-steel-50 p-3 text-xs ring-1 ring-steel-200/80">
                        <div>
                          <dt className="text-steel-500">Available Thicknesses</dt>
                          <dd className="mt-0.5 font-bold text-navy-900">
                            {cat.thicknesses.map((t) => `${formatThickness(t)} mm`).join(', ')}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-steel-500">Available Widths</dt>
                          <dd className="mt-0.5 font-bold text-navy-900">{cat.widths.length} Widths</dd>
                        </div>
                      </dl>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectCategoryCard(cat.height)}
                      className={`mt-5 w-full ${isSelected ? 'btn-primary' : 'btn-navy'}`}
                    >
                      <span>View Products</span>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* FILTER BAR & STRUCTURED PRODUCT BROWSER */}
        <section ref={browserRef} className="scroll-mt-24 space-y-6">
          <div className="rounded-2xl border border-steel-200 bg-steel-50 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-steel-200 pb-4">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-accent-600" />
                <h2 className="font-display text-xl font-bold uppercase tracking-wide text-navy-900">
                  Filter Configurations
                </h2>
              </div>
              {hasCustomFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-md border border-steel-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-navy-700 hover:bg-steel-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Filter by Height */}
              <div>
                <label htmlFor="filter-height" className="mb-1.5 block text-xs font-semibold uppercase text-steel-600">
                  Height (mm)
                </label>
                <select
                  id="filter-height"
                  value={selectedHeight}
                  onChange={(e) => {
                    const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
                    setSelectedHeight(val);
                    if (val === 'all') {
                      setSearchParams({}, { replace: true });
                    } else {
                      setSearchParams({ height: String(val) }, { replace: true });
                    }
                  }}
                  className="input-field"
                >
                  {categories.map((c) => (
                    <option key={c.height} value={c.height}>
                      {c.height} mm Height ({c.widths.length} widths)
                    </option>
                  ))}
                  <option value="all">All Heights (Compare Across Series)</option>
                </select>
              </div>

              {/* Filter by Thickness */}
              <div>
                <label
                  htmlFor="filter-thickness"
                  className="mb-1.5 block text-xs font-semibold uppercase text-steel-600"
                >
                  Thickness (mm)
                </label>
                <select
                  id="filter-thickness"
                  value={selectedThickness}
                  onChange={(e) =>
                    setSelectedThickness(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="input-field"
                >
                  {categoryThicknesses.map((t) => (
                    <option key={t} value={t}>
                      {formatThickness(t)} mm Thickness
                    </option>
                  ))}
                  <option value="all">All Thicknesses ({categoryThicknesses.map(formatThickness).join(' & ')} mm)</option>
                </select>
              </div>

              {/* Search by Width */}
              <div>
                <label htmlFor="filter-width" className="mb-1.5 block text-xs font-semibold uppercase text-steel-600">
                  Search by Width (mm)
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
                  <input
                    id="filter-width"
                    type="text"
                    inputMode="numeric"
                    value={widthSearch}
                    onChange={(e) => setWidthSearch(e.target.value)}
                    placeholder="e.g. 300, 600, 1000"
                    className="input-field pl-9"
                  />
                </div>
              </div>

              {/* Filter by Availability */}
              <div>
                <label
                  htmlFor="filter-availability"
                  className="mb-1.5 block text-xs font-semibold uppercase text-steel-600"
                >
                  Availability
                </label>
                <select
                  id="filter-availability"
                  value={availabilityFilter}
                  onChange={(e) => setAvailabilityFilter(e.target.value as Availability | 'all')}
                  className="input-field"
                >
                  <option value="all">All Availability Statuses</option>
                  {(['limited_stock', 'made_to_order', 'in_stock', 'out_of_stock'] as Availability[])
                    .filter((st) => availableStatuses.includes(st) || st === 'limited_stock' || st === 'made_to_order')
                    .map((st) => (
                      <option key={st} value={st}>
                        {AVAILABILITY_LABELS[st]}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>

          {/* HEIGHT PILLS + THICKNESS TABS BAR */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-steel-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-bold uppercase tracking-wider text-steel-500">Height:</span>
              {categories.map((cat) => (
                <button
                  key={cat.height}
                  type="button"
                  onClick={() => {
                    setSelectedHeight(cat.height);
                    setSearchParams({ height: String(cat.height) }, { replace: true });
                  }}
                  className={`rounded-md px-3.5 py-1.5 font-display text-base font-bold uppercase tracking-wide transition ${
                    selectedHeight === cat.height
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'bg-steel-100 text-navy-900 hover:bg-steel-200'
                  }`}
                >
                  {cat.height} MM
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-steel-500">
                <Layers className="h-3.5 w-3.5 text-accent-500" />
                Thickness Tabs:
              </span>
              {categoryThicknesses.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedThickness(t)}
                  className={`rounded-md px-4 py-1.5 font-display text-base font-bold uppercase tracking-wide transition ${
                    selectedThickness === t
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'border border-steel-300 bg-white text-navy-900 hover:border-navy-700'
                  }`}
                >
                  {formatThickness(t)} MM
                </button>
              ))}
            </div>
          </div>

          {/* PRODUCT DISPLAY */}
          {loading ? (
            <div className="rounded-xl border border-steel-200 bg-white p-12 text-center text-sm text-steel-600">
              Loading perforated cable tray configurations from database...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-steel-200 bg-white p-12 text-center">
              <p className="font-display text-2xl font-bold uppercase text-navy-900">
                No Matching Configurations Found
              </p>
              <p className="mt-1 text-sm text-steel-600">
                Try clearing your width search or resetting the height, thickness, and availability filters.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button type="button" onClick={handleResetFilters} className="btn-navy">
                  <RotateCcw className="h-4 w-4" />
                  <span>Reset Filters</span>
                </button>
                <Link to="/contact" className="btn-outline">
                  Enquire About Custom Dimensions
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-10">
              {groupedSections.map((group) => (
                <div key={group.key} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-navy-900 pb-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="rounded bg-navy-900 px-3 py-1 font-display text-lg font-bold uppercase tracking-wider text-white">
                        HEIGHT: {group.height} MM
                      </span>
                      <span className="rounded bg-accent-500 px-3 py-1 font-display text-lg font-bold uppercase tracking-wider text-white">
                        THICKNESS: {formatThickness(group.thickness)} MM
                      </span>
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-steel-600">
                      Showing {group.products.length}{' '}
                      {group.products.length === 1 ? 'Configuration' : 'Configurations'}
                    </span>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {group.products.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

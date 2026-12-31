import type { Availability, Product } from '../types';

export interface HeightCategory {
  height: number;
  products: Product[];
  thicknesses: number[];
  widths: number[];
}

/** Groups active products into height categories (derived from data - new heights appear automatically). */
export function groupByHeight(products: Product[]): HeightCategory[] {
  const map = new Map<number, Product[]>();
  for (const p of products) {
    const list = map.get(p.height_mm) ?? [];
    list.push(p);
    map.set(p.height_mm, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([height, list]) => ({
      height,
      products: sortProducts(list),
      thicknesses: uniqueSorted(list.map((p) => Number(p.thickness_mm))),
      widths: uniqueSorted(list.map((p) => p.width_mm)),
    }));
}

export function uniqueSorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

export function sortProducts(list: Product[]): Product[] {
  return [...list].sort(
    (a, b) =>
      a.height_mm - b.height_mm ||
      Number(a.thickness_mm) - Number(b.thickness_mm) ||
      a.width_mm - b.width_mm,
  );
}

export interface CatalogueFilters {
  height: number | 'all';
  thickness: number | 'all';
  width: string; // free-text search on width
  availability: Availability | 'all';
}

export const DEFAULT_FILTERS: CatalogueFilters = {
  height: 'all',
  thickness: 'all',
  width: '',
  availability: 'all',
};

export function filterProducts(products: Product[], f: CatalogueFilters): Product[] {
  const widthQuery = f.width.replace(/[^0-9]/g, '');
  return sortProducts(
    products.filter((p) => {
      if (f.height !== 'all' && p.height_mm !== f.height) return false;
      if (f.thickness !== 'all' && Number(p.thickness_mm) !== f.thickness) return false;
      if (f.availability !== 'all' && p.availability !== f.availability) return false;
      if (widthQuery && !String(p.width_mm).startsWith(widthQuery)) return false;
      return true;
    }),
  );
}

export interface ProductGroup {
  key: string;
  height: number;
  thickness: number;
  products: Product[];
}

/** Groups a (filtered) product list by height + thickness for organised display. */
export function groupByHeightAndThickness(products: Product[]): ProductGroup[] {
  const groups = new Map<string, ProductGroup>();
  for (const p of sortProducts(products)) {
    const t = Number(p.thickness_mm);
    const key = `${p.height_mm}|${t}`;
    if (!groups.has(key)) groups.set(key, { key, height: p.height_mm, thickness: t, products: [] });
    groups.get(key)!.products.push(p);
  }
  return [...groups.values()];
}

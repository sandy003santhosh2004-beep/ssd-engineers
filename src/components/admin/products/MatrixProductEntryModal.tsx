import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Grid3X3, Save, X } from 'lucide-react';
import type { BatchCreateResult, BatchProductInput, Product } from '../../../types';
import { createProductsBatch, PERFORATED_CATEGORY } from '../../../lib/api';
import { formatThickness } from '../../../lib/format';
import { previewProductSku } from '../../../lib/productManagement';
import { errorMessage } from '../../../lib/supabase';

interface MatrixRow {
  key: string;
  height_mm: number;
  thickness_mm: number;
  width_mm: number;
  sku: string;
  selected: boolean;
  isDuplicate: boolean;
  priceInput: string;
  stockInput: string;
  minStockInput: string;
}

interface MatrixProductEntryModalProps {
  existingProducts: Product[];
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

const PCT_CATEGORIES = [{ id: 'pct', name: PERFORATED_CATEGORY, code: 'PCT' }];

function parseNumberList(input: string, min: number, max: number, allowDecimal: boolean): number[] {
  const nums = input
    .split(/[\s,;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= min && n <= max)
    .map((n) => (allowDecimal ? Math.round(n * 100) / 100 : Math.round(n)));
  return [...new Set(nums)].sort((a, b) => a - b);
}

export function MatrixProductEntryModal({
  existingProducts,
  onClose,
  onSuccess,
}: MatrixProductEntryModalProps) {
  const [material, setMaterial] = useState('');
  const [finish, setFinish] = useState('');
  const [lengthInput, setLengthInput] = useState('');
  const [stockUnit, setStockUnit] = useState('pcs');

  const [heightsInput, setHeightsInput] = useState('50, 75, 100');
  const [thicknessesInput, setThicknessesInput] = useState('1.8, 2');
  const [widthsInput, setWidthsInput] = useState('50, 100, 150, 300');

  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<BatchCreateResult | null>(null);

  const existingConfigKeys = useMemo(
    () =>
      new Set(
        existingProducts.map(
          (p) =>
            `${p.width_mm}|${p.height_mm}|${Number(p.thickness_mm)}|${p.length_mm ?? 0}|${(p.material ?? '').toLowerCase()}|${(p.finish ?? '').toLowerCase()}`,
        ),
      ),
    [existingProducts],
  );

  const existingSkus = useMemo(
    () => new Set(existingProducts.map((p) => p.sku.toUpperCase())),
    [existingProducts],
  );

  function handleGenerate() {
    setErr(null);
    setResult(null);

    const heights = parseNumberList(heightsInput, 10, 1000, false);
    const thicknesses = parseNumberList(thicknessesInput, 0.1, 10, true);
    const widths = parseNumberList(widthsInput, 10, 3000, false);

    if (heights.length === 0 || thicknesses.length === 0 || widths.length === 0) {
      setErr('Enter valid numeric lists for Heights (10–1000), Thicknesses (0.1–10), and Widths (10–3000).');
      return;
    }

    let lengthMm: number | null = null;
    if (lengthInput.trim() !== '') {
      const l = Math.round(Number(lengthInput));
      if (!Number.isFinite(l) || l < 100 || l > 12000) {
        setErr('Length must be between 100 and 12000 mm (or leave blank).');
        return;
      }
      lengthMm = l;
    }

    const totalCombos = heights.length * thicknesses.length * widths.length;
    if (totalCombos > 500) {
      setErr(`Generated ${totalCombos} combinations. Please keep each matrix batch to 500 combinations or fewer.`);
      return;
    }

    const matKey = material.trim().toLowerCase();
    const finKey = finish.trim().toLowerCase();

    const generated: MatrixRow[] = [];
    for (const h of heights) {
      for (const t of thicknesses) {
        for (const w of widths) {
          const cfgKey = `${w}|${h}|${t}|${lengthMm ?? 0}|${matKey}|${finKey}`;
          let sku = previewProductSku(PERFORATED_CATEGORY, h, t, w, PCT_CATEGORIES);
          const isDuplicate = existingConfigKeys.has(cfgKey);
          if (!isDuplicate && existingSkus.has(sku.toUpperCase())) {
            // Different material/finish/length than existing base config -> auto-suffix SKU preview
            let suffix = 2;
            while (existingSkus.has(`${sku}-${suffix}`.toUpperCase())) suffix++;
            sku = `${sku}-${suffix}`;
          }
          generated.push({
            key: `${h}-${t}-${w}`,
            height_mm: h,
            thickness_mm: t,
            width_mm: w,
            sku,
            selected: false,
            isDuplicate,
            priceInput: '',
            stockInput: '0',
            minStockInput: '0',
          });
        }
      }
    }
    setRows(generated);
  }

  function updateRow(key: string, patch: Partial<MatrixRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function selectAllAvailable(checked: boolean) {
    setRows((prev) => prev.map((r) => (r.isDuplicate ? r : { ...r, selected: checked })));
  }

  const selectedRows = useMemo(() => rows.filter((r) => r.selected && !r.isDuplicate), [rows]);
  const duplicateCount = useMemo(() => rows.filter((r) => r.isDuplicate).length, [rows]);

  async function handleSaveSelected() {
    setErr(null);
    setResult(null);

    if (selectedRows.length === 0) {
      setErr('Select at least one non-duplicate combination to save.');
      return;
    }

    let lengthMm: number | null = null;
    if (lengthInput.trim() !== '') {
      const l = Math.round(Number(lengthInput));
      if (!Number.isFinite(l) || l < 100 || l > 12000) {
        setErr('Length must be between 100 and 12000 mm (or leave blank).');
        return;
      }
      lengthMm = l;
    }

    const seenSkus = new Set<string>();
    const payload: BatchProductInput[] = [];

    for (const r of selectedRows) {
      const cleanSku = r.sku.trim().toUpperCase().replace(/\s+/g, '-');
      if (!cleanSku) {
        setErr(`SKU cannot be empty for ${r.height_mm} × ${r.width_mm} × ${formatThickness(r.thickness_mm)} mm.`);
        return;
      }
      if (existingSkus.has(cleanSku) || seenSkus.has(cleanSku)) {
        setErr(`Duplicate SKU "${cleanSku}". Every selected product must have a unique SKU.`);
        return;
      }
      seenSkus.add(cleanSku);

      let price: number | null = null;
      if (r.priceInput.trim() !== '') {
        const p = Number(r.priceInput);
        if (!Number.isFinite(p) || p <= 0 || p >= 100000) {
          setErr(`Invalid price for ${cleanSku}. Enter a price > 0 or leave blank.`);
          return;
        }
        price = Math.round(p * 100) / 100;
      }

      const stock = r.stockInput.trim() === '' ? 0 : Number(r.stockInput);
      const minStock = r.minStockInput.trim() === '' ? 0 : Number(r.minStockInput);
      if (!Number.isFinite(stock) || stock < 0 || !Number.isFinite(minStock) || minStock < 0) {
        setErr(`Invalid stock quantity for ${cleanSku}. Stock must be 0 or greater.`);
        return;
      }

      payload.push({
        category: PERFORATED_CATEGORY,
        product_type: PERFORATED_CATEGORY,
        material: material.trim() || null,
        finish: finish.trim() || null,
        length_mm: lengthMm,
        sku: cleanSku,
        height_mm: r.height_mm,
        width_mm: r.width_mm,
        thickness_mm: r.thickness_mm,
        price_per_kg: price,
        opening_stock: stock,
        current_stock: stock,
        minimum_stock: minStock,
        stock_unit: stockUnit.trim() || 'pcs',
        availability: stock > 0 ? 'in_stock' : 'made_to_order',
        is_active: true,
      });
    }

    setSaving(true);
    try {
      const res = await createProductsBatch(payload);
      setResult(res);
      if (res.created_count > 0) {
        await onSuccess(
          `Matrix Entry created ${res.created_count} Perforated Cable Tray configuration(s)${
            res.failed_count > 0 ? ` (${res.failed_count} skipped/failed)` : ''
          }.`,
        );
        if (res.failed_count === 0) {
          onClose();
        }
      }
    } catch (e) {
      setErr(errorMessage(e, 'Failed to save matrix products.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-steel-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Grid3X3 className="h-5 w-5 text-accent-400" />
            <div>
              <h3 className="font-display text-xl font-bold uppercase">
                Perforated Cable Tray — Matrix Product Entry
              </h3>
              <p className="text-xs text-steel-300">
                Generate Height × Thickness × Width combinations for Perforated Cable Trays, select which configurations
                to create, enter individual prices &amp; stock, and save together.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-steel-300 hover:bg-navy-800"
            aria-label="Close matrix entry"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
          {err && (
            <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{err}</span>
            </div>
          )}

          {result && (
            <div className="space-y-1 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-950">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Created: {result.created_count} | Failed / Duplicates: {result.failed_count}
                </span>
              </div>
              {result.errors.length > 0 && (
                <ul className="list-inside list-disc text-red-800">
                  {result.errors.map((e, i) => (
                    <li key={i}>
                      Row {e.row} ({e.sku || 'auto'}): {e.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Step 1: Configuration Attributes & Dimensions */}
          <div className="rounded-xl border border-steel-200 bg-steel-50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-steel-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase text-steel-500">Product Category:</span>
                <span className="rounded-md bg-navy-900 px-2.5 py-1 font-bold uppercase tracking-wide text-white">
                  Perforated Cable Tray (PCT)
                </span>
              </div>
              <span className="text-[11px] text-steel-600">SSD Engineers manufactures Perforated Cable Trays only</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Material (Optional)</label>
                <input
                  type="text"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="e.g. GI, MS, SS 304"
                  className="input-field py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Finish (Optional)</label>
                <input
                  type="text"
                  value={finish}
                  onChange={(e) => setFinish(e.target.value)}
                  placeholder="e.g. Pre-Galvanized, Hot-Dip, Powder Coated"
                  className="input-field py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Length in mm (Optional)</label>
                <input
                  type="number"
                  min="100"
                  max="12000"
                  value={lengthInput}
                  onChange={(e) => setLengthInput(e.target.value)}
                  placeholder="e.g. 2500"
                  className="input-field py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Stock Unit</label>
                <select value={stockUnit} onChange={(e) => setStockUnit(e.target.value)} className="input-field py-2">
                  <option value="pcs">pcs</option>
                  <option value="kg">kg</option>
                  <option value="rm">rm (running meter)</option>
                  <option value="lengths">lengths</option>
                </select>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">
                  Heights in mm (comma-separated)
                </label>
                <input
                  type="text"
                  value={heightsInput}
                  onChange={(e) => setHeightsInput(e.target.value)}
                  placeholder="50, 75, 100"
                  className="input-field py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">
                  Thicknesses in mm (comma-separated)
                </label>
                <input
                  type="text"
                  value={thicknessesInput}
                  onChange={(e) => setThicknessesInput(e.target.value)}
                  placeholder="1.8, 2"
                  className="input-field py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">
                  Widths in mm (comma-separated)
                </label>
                <input
                  type="text"
                  value={widthsInput}
                  onChange={(e) => setWidthsInput(e.target.value)}
                  placeholder="50, 100, 150, 300"
                  className="input-field py-2"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-steel-600">
                Existing combinations are automatically flagged as duplicates and skipped. Only checked rows are
                created.
              </p>
              <button type="button" onClick={handleGenerate} className="btn-navy py-2 text-xs">
                <Grid3X3 className="h-4 w-4 text-accent-400" />
                <span>Generate Combinations Preview</span>
              </button>
            </div>
          </div>

          {/* Step 2: Editable Excel-Style Matrix Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-navy-900">
                  Preview: {rows.length} combinations ({rows.length - duplicateCount} new, {duplicateCount} already in
                  database) — <span className="text-accent-600">{selectedRows.length} selected</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => selectAllAvailable(true)}
                    className="rounded border border-steel-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-steel-50"
                  >
                    Select All New
                  </button>
                  <button
                    type="button"
                    onClick={() => selectAllAvailable(false)}
                    className="rounded border border-steel-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-steel-50"
                  >
                    Deselect All
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-steel-200">
                <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
                  <thead className="bg-navy-900 font-semibold uppercase tracking-wider text-white">
                    <tr>
                      <th className="w-16 px-3 py-2.5 text-center">Create</th>
                      <th className="px-3 py-2.5">Height</th>
                      <th className="px-3 py-2.5">Thickness</th>
                      <th className="px-3 py-2.5">Width</th>
                      <th className="px-3 py-2.5">SKU (Auto / Editable)</th>
                      <th className="px-3 py-2.5">Price / kg (₹)</th>
                      <th className="px-3 py-2.5">Opening Stock ({stockUnit})</th>
                      <th className="px-3 py-2.5">Min Stock</th>
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-steel-100 bg-white">
                    {rows.map((r) => (
                      <tr
                        key={r.key}
                        className={
                          r.isDuplicate
                            ? 'bg-steel-50 text-steel-400'
                            : r.selected
                              ? 'bg-accent-50/40'
                              : 'hover:bg-steel-50/60'
                        }
                      >
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            disabled={r.isDuplicate}
                            checked={r.selected}
                            onChange={(e) => updateRow(r.key, { selected: e.target.checked })}
                            className="h-4 w-4 rounded border-steel-300"
                            aria-label={`Select ${r.sku}`}
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold">{r.height_mm} mm</td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold">
                          {formatThickness(r.thickness_mm)} mm
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold">{r.width_mm} mm</td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            disabled={r.isDuplicate}
                            value={r.sku}
                            onChange={(e) => updateRow(r.key, { sku: e.target.value.toUpperCase() })}
                            className="w-44 rounded border border-steel-300 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-navy-900 disabled:bg-steel-100"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            disabled={r.isDuplicate}
                            value={r.priceInput}
                            onChange={(e) => updateRow(r.key, { priceInput: e.target.value, selected: true })}
                            placeholder="Optional"
                            className="w-28 rounded border border-steel-300 bg-white px-2 py-1 text-xs text-navy-900 disabled:bg-steel-100"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="number"
                            step="1"
                            min="0"
                            disabled={r.isDuplicate}
                            value={r.stockInput}
                            onChange={(e) => updateRow(r.key, { stockInput: e.target.value, selected: true })}
                            className="w-24 rounded border border-steel-300 bg-white px-2 py-1 text-xs text-navy-900 disabled:bg-steel-100"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="number"
                            step="1"
                            min="0"
                            disabled={r.isDuplicate}
                            value={r.minStockInput}
                            onChange={(e) => updateRow(r.key, { minStockInput: e.target.value })}
                            className="w-20 rounded border border-steel-300 bg-white px-2 py-1 text-xs text-navy-900 disabled:bg-steel-100"
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {r.isDuplicate ? (
                            <span className="rounded-full bg-steel-200 px-2 py-0.5 text-[10px] font-bold uppercase text-steel-600">
                              Already Exists
                            </span>
                          ) : r.selected ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 ring-1 ring-emerald-600/20">
                              Will Create
                            </span>
                          ) : (
                            <span className="text-[10px] uppercase text-steel-400">Not Selected</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-steel-200 bg-steel-50 px-6 py-3.5">
          <span className="text-xs text-steel-600">
            Selected combinations to save: <strong className="text-navy-900">{selectedRows.length}</strong>
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-outline py-2 text-xs">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveSelected}
              disabled={saving || selectedRows.length === 0}
              className="btn-primary py-2 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving Products...' : `Save ${selectedRows.length} Selected Product(s)`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

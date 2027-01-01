import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import type { BatchCreateResult, BatchProductInput, Product } from '../../../types';
import { createProductsBatch } from '../../../lib/api';
import {
  downloadImportTemplate,
  parseImportRows,
  readSpreadsheetFile,
} from '../../../lib/productManagement';
import { errorMessage } from '../../../lib/supabase';

interface ProductImportModalProps {
  existingProducts: Product[];
  onClose: () => void;
  onImported: (message: string) => Promise<void>;
}

export function ProductImportModal({ existingProducts, onClose, onImported }: ProductImportModalProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [validItems, setValidItems] = useState<BatchProductInput[]>([]);
  const [validationErrors, setValidationErrors] = useState<{ row: number; sku: string | null; message: string }[]>([]);
  const [importing, setImporting] = useState(false);
  const [serverResult, setServerResult] = useState<BatchCreateResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setServerResult(null);
    setFileName(file.name);
    try {
      const rawRows = await readSpreadsheetFile(file);
      if (rawRows.length === 0) {
        setErr('The uploaded spreadsheet contains no data rows.');
        setValidItems([]);
        setValidationErrors([]);
        return;
      }
      const parsed = parseImportRows(rawRows, existingProducts);
      setValidItems(parsed.validItems);
      setValidationErrors(parsed.validationErrors);
    } catch (error) {
      setErr(errorMessage(error, 'Could not parse spreadsheet. Upload a valid .xlsx or .csv file.'));
      setValidItems([]);
      setValidationErrors([]);
    } finally {
      e.target.value = '';
    }
  }

  async function handleRunImport() {
    if (validItems.length === 0) return;
    setErr(null);
    setImporting(true);
    try {
      const res = await createProductsBatch(validItems);
      setServerResult(res);
      if (res.created_count > 0) {
        await onImported(
          `Imported ${res.created_count} product(s) from ${fileName || 'file'}${
            res.failed_count + validationErrors.length > 0
              ? ` (${res.failed_count + validationErrors.length} row(s) skipped/failed)`
              : ''
          }.`,
        );
      }
    } catch (error) {
      setErr(errorMessage(error, 'Bulk product import failed.'));
    } finally {
      setImporting(false);
    }
  }

  const allFailures = [...validationErrors, ...(serverResult?.errors ?? [])];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-accent-400" />
            <div>
              <h3 className="font-display text-xl font-bold uppercase">Import Products (Excel / CSV)</h3>
              <p className="text-xs text-steel-300">
                Bulk-create products with automatic SKU/barcode validation, duplicate checks, and error reporting.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1.5 text-steel-300 hover:bg-navy-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-steel-200 bg-steel-50 p-4">
            <div>
              <div className="font-bold text-navy-900">1. Upload .xlsx or .csv Spreadsheet</div>
              <p className="mt-0.5 text-steel-600">
                Columns: Product Name, Category, Product Type, Material, Height (mm), Width (mm), Thickness (mm), SKU
                (optional), Price per kg (INR), Opening Stock, Current Stock, Minimum Stock, Stock Unit.
              </p>
            </div>
            <button type="button" onClick={downloadImportTemplate} className="btn-outline py-2 text-xs">
              <Download className="h-3.5 w-3.5" />
              <span>Download Excel Template</span>
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-steel-300 bg-white p-6 text-center transition hover:border-navy-700 hover:bg-steel-50">
            <Upload className="h-7 w-7 text-accent-500" />
            <span className="mt-2 font-bold text-navy-900">
              {fileName ? `Selected: ${fileName}` : 'Click to choose Excel (.xlsx) or CSV (.csv) file'}
            </span>
            <span className="mt-0.5 text-[11px] text-steel-500">Validates duplicates, prices, specs, and stock</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileSelect} className="sr-only" />
          </label>

          {err && (
            <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{err}</span>
            </div>
          )}

          {/* Validation Summary */}
          {(validItems.length > 0 || validationErrors.length > 0) && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <div className="text-[11px] font-semibold uppercase text-emerald-700">Valid Rows Ready</div>
                <div className="mt-0.5 font-display text-2xl font-extrabold text-emerald-900">
                  {validItems.length}
                </div>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <div className="text-[11px] font-semibold uppercase text-red-700">Validation / Import Errors</div>
                <div className="mt-0.5 font-display text-2xl font-extrabold text-red-900">{allFailures.length}</div>
              </div>
            </div>
          )}

          {serverResult && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 font-semibold text-emerald-950">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Import Report: {serverResult.created_count} product(s) created successfully,{' '}
                {serverResult.failed_count + validationErrors.length} failed/skipped.
              </span>
            </div>
          )}

          {allFailures.length > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-lg border border-red-200 bg-red-50/70 p-3">
              <div className="mb-1.5 font-bold uppercase text-red-900">Failure Report</div>
              <ul className="space-y-1 text-red-900">
                {allFailures.map((f, i) => (
                  <li key={i}>
                    <strong>Row {f.row}</strong>
                    {f.sku ? ` (${f.sku})` : ''}: {f.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-steel-200 pt-4">
            <button type="button" onClick={onClose} className="btn-outline py-2 text-xs">
              Close
            </button>
            <button
              type="button"
              onClick={handleRunImport}
              disabled={importing || validItems.length === 0 || Boolean(serverResult)}
              className="btn-primary py-2 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{importing ? 'Importing...' : `Import ${validItems.length} Valid Product(s)`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

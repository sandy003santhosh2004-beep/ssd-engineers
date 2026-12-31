import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Layers,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { Product, Quotation } from '../types';
import { useAppData } from '../context/AppDataContext';
import { useQuoteCart } from '../context/QuoteCartContext';
import { RateBanner } from '../components/RateBanner';
import { createQuotation, submitEnquiry } from '../lib/api';
import { groupByHeight } from '../lib/catalogue';
import { formatDimensions, formatINR, formatThickness, formatWeight } from '../lib/format';
import { downloadQuotationPdf, ESTIMATE_STAMP, loadImageAsDataUrl, PRICE_DISCLAIMER } from '../lib/pdf';
import { lineSubtotal, NO_PRICE_MESSAGE, parseWeight } from '../lib/quote';
import { errorMessage } from '../lib/supabase';
import {
  hasErrors,
  validateEmail,
  validateMaxLength,
  validateName,
  validatePhone,
  type FieldErrors,
} from '../lib/validation';
import { buildQuoteWhatsAppMessage, telLink, whatsappLink } from '../lib/whatsapp';

import { Link } from 'react-router-dom';
import {
  AVAILABILITY_LABELS,
  AVAILABILITY_STYLES,
} from '../lib/format';

interface CalculatorProductRowProps {
  product: Product;
}

function CalculatorProductRow({ product }: CalculatorProductRowProps) {
  const { addOrUpdateLine, getLineWeight } = useQuoteCart();
  const inQuoteWeight = getLineWeight(product.id);
  const [weight, setWeight] = useState<string>(inQuoteWeight ? String(inQuoteWeight) : '');
  const [err, setErr] = useState<string | null>(null);
  const [addedFlash, setAddedFlash] = useState(false);

  useEffect(() => {
    if (inQuoteWeight !== null) {
      setWeight(String(inQuoteWeight));
    }
  }, [inQuoteWeight]);

  const hasPrice = product.price_per_kg !== null && product.price_per_kg > 0;
  const parsed = parseWeight(weight);
  const preview = hasPrice && parsed ? lineSubtotal(parsed, product.price_per_kg) : null;
  const disabled = product.availability === 'out_of_stock' || !hasPrice;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (disabled) return;
    const valid = parseWeight(weight);
    if (!valid) {
      setErr('Enter weight > 0 kg');
      return;
    }
    setErr(null);
    addOrUpdateLine(product, valid, 'set');
    setAddedFlash(true);
    window.setTimeout(() => setAddedFlash(false), 1400);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition sm:flex-row sm:items-center ${
        inQuoteWeight !== null && hasPrice
          ? 'border-accent-500/60 bg-accent-50/40 shadow-sm'
          : 'border-steel-200 bg-white hover:border-navy-700/40'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xl font-bold text-navy-900">{formatDimensions(product)}</span>
          <span className="rounded bg-navy-900 px-2 py-0.5 text-xs font-semibold text-white">
            {formatThickness(product.thickness_mm)} mm
          </span>
          {product.material && (
            <span className="rounded bg-steel-100 px-2 py-0.5 text-[11px] font-bold uppercase text-navy-800">
              {product.material}
            </span>
          )}
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
              AVAILABILITY_STYLES[product.availability]
            }`}
          >
            {AVAILABILITY_LABELS[product.availability]}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-steel-600">
          <span className="font-mono text-[11px] text-steel-500">{product.product_code}</span>
          <span>•</span>
          {hasPrice ? (
            <span>
              Price: <strong className="text-navy-900">{formatINR(product.price_per_kg!)}/kg</strong>
            </span>
          ) : (
            <span className="font-medium text-amber-800">{NO_PRICE_MESSAGE}</span>
          )}
          {preview !== null && (
            <>
              <span>•</span>
              <span className="font-semibold text-navy-900">Subtotal: {formatINR(preview)}</span>
            </>
          )}
        </div>
      </div>

      {hasPrice ? (
        <div className="flex items-start gap-2 sm:items-center">
          <div className="w-36 sm:w-36">
            <label htmlFor={`calc-w-${product.id}`} className="sr-only">
              Weight in kg for {formatDimensions(product)} ({formatThickness(product.thickness_mm)} mm)
            </label>
            <div className="relative">
              <input
                id={`calc-w-${product.id}`}
                type="number"
                inputMode="decimal"
                step="0.001"
                min="0.001"
                max="100000"
                disabled={disabled}
                value={weight}
                onChange={(e) => {
                  setWeight(e.target.value);
                  if (err) setErr(null);
                }}
                placeholder="Weight (kg)"
                className="input-field py-2 pr-8 text-sm"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-steel-500">
                kg
              </span>
            </div>
            {err && <p className="mt-0.5 text-[11px] font-medium text-red-600">{err}</p>}
          </div>

          <button
            type="submit"
            disabled={disabled}
            className={`shrink-0 px-3.5 py-2 text-xs font-semibold ${
              addedFlash
                ? 'inline-flex items-center gap-1.5 rounded-md bg-emerald-600 text-white'
                : inQuoteWeight !== null
                  ? 'btn-navy py-2 text-xs'
                  : 'btn-primary py-2 text-xs'
            }`}
          >
            {addedFlash ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Saved
              </>
            ) : inQuoteWeight !== null ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Update
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Add
              </>
            )}
          </button>
        </div>
      ) : (
        <Link to="/contact" className="btn-outline shrink-0 py-2 text-xs">
          <Phone className="h-3.5 w-3.5 text-accent-600" />
          <span>Contact Us</span>
        </Link>
      )}
    </form>
  );
}

type CustomerField = 'name' | 'phone' | 'email' | 'company' | 'notes';

export function CalculatorPage() {
  const { products, company, isLiveDatabase, openSetupModal } = useAppData();
  const { lines, totals, customer, setCustomer, addOrUpdateLine, removeLine, clearLines } = useQuoteCart();

  const categories = useMemo(() => groupByHeight(products), [products]);
  const [selectedHeight, setSelectedHeight] = useState<number>(() => categories[0]?.height ?? 50);
  const [selectedThickness, setSelectedThickness] = useState<number>(1.8);
  const [widthFilter, setWidthFilter] = useState('');

  const [errors, setErrors] = useState<FieldErrors<CustomerField>>({});
  const [busyAction, setBusyAction] = useState<'pdf' | 'draft_pdf' | 'enquiry' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [enquirySuccess, setEnquirySuccess] = useState<string | null>(null);
  const [savedQuotation, setSavedQuotation] = useState<Quotation | null>(null);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.height === selectedHeight)) {
      setSelectedHeight(categories[0].height);
    }
  }, [categories, selectedHeight]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.height === selectedHeight) ?? categories[0] ?? null,
    [categories, selectedHeight],
  );

  useEffect(() => {
    if (activeCategory && !activeCategory.thicknesses.includes(selectedThickness)) {
      setSelectedThickness(activeCategory.thicknesses[0] ?? 1.8);
    }
  }, [activeCategory, selectedThickness]);

  const displayedProducts = useMemo(() => {
    if (!activeCategory) return [];
    const wQuery = widthFilter.replace(/[^0-9]/g, '');
    return activeCategory.products.filter((p) => {
      if (Number(p.thickness_mm) !== selectedThickness) return false;
      if (wQuery && !String(p.width_mm).startsWith(wQuery)) return false;
      return true;
    });
  }, [activeCategory, selectedThickness, widthFilter]);

  function validateCustomerForm(): boolean {
    const next: FieldErrors<CustomerField> = {
      name: validateName(customer.name),
      phone: validatePhone(customer.phone, true),
      email: validateEmail(customer.email, false),
      company: validateMaxLength(customer.company, 160, 'Company name'),
      notes: validateMaxLength(customer.notes, 1000, 'Notes'),
    };
    setErrors(next);
    return !hasErrors(next);
  }

  async function handleSaveAndDownloadPdf() {
    setActionError(null);
    setEnquirySuccess(null);

    if (lines.length === 0) {
      setActionError('Add at least one cable tray configuration to generate a quotation.');
      return;
    }
    if (!validateCustomerForm()) {
      setActionError('Please fill in your name and a valid mobile number before generating the PDF quotation.');
      return;
    }

    if (!isLiveDatabase) {
      setActionError(
        'Supabase is not connected (.env.local missing), so official numbered quotations cannot be saved to PostgreSQL yet. Configure Supabase or use "Download Unsaved Draft PDF" below.',
      );
      return;
    }

    setBusyAction('pdf');
    try {
      const quotation = await createQuotation(customer, lines);
      setSavedQuotation(quotation);
      const logoDataUrl = await loadImageAsDataUrl(company.logo_url);
      await downloadQuotationPdf({ quotation, company, logoDataUrl });
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to save quotation and generate PDF.'));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadDraftPdf() {
    setActionError(null);
    if (lines.length === 0) {
      setActionError('Add at least one cable tray configuration first.');
      return;
    }
    if (!validateCustomerForm()) {
      setActionError('Please enter your name and mobile number for the PDF header.');
      return;
    }

    setBusyAction('draft_pdf');
    try {
      const nowIso = new Date().toISOString();
      const draftQuotation: Quotation = {
        id: 'draft-preview',
        quotation_number: 'DRAFT-UNSAVED',
        customer_name: customer.name.trim(),
        customer_phone: customer.phone.trim(),
        customer_email: customer.email.trim() || null,
        customer_company: customer.company.trim() || null,
        customer_notes: customer.notes.trim() || null,
        total_weight_kg: totals.totalWeightKg,
        rate_per_kg: null,
        rate_effective_at: null,
        currency: 'INR',
        grand_total: totals.grandTotal,
        created_at: nowIso,
        items: lines.map((l, idx) => {
          const itemRate = l.product.price_per_kg ?? 0;
          return {
            line_no: idx + 1,
            product_id: l.product.id,
            product_name: l.product.name,
            product_code: l.product.product_code,
            material: l.product.material,
            width_mm: l.product.width_mm,
            height_mm: l.product.height_mm,
            thickness_mm: l.product.thickness_mm,
            availability: l.product.availability,
            weight_kg: l.weightKg,
            rate_per_kg: itemRate,
            subtotal: lineSubtotal(l.weightKg, itemRate),
          };
        }),
      };
      const logoDataUrl = await loadImageAsDataUrl(company.logo_url);
      await downloadQuotationPdf({ quotation: draftQuotation, company, logoDataUrl });
    } catch (err) {
      setActionError(errorMessage(err, 'Failed to generate PDF document.'));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRedownloadSavedPdf() {
    if (!savedQuotation) return;
    setBusyAction('pdf');
    try {
      const logoDataUrl = await loadImageAsDataUrl(company.logo_url);
      await downloadQuotationPdf({ quotation: savedQuotation, company, logoDataUrl });
    } finally {
      setBusyAction(null);
    }
  }

  function handleWhatsAppEnquiry() {
    setActionError(null);
    if (lines.length === 0) {
      setActionError('Add at least one product to prepare a WhatsApp quotation message.');
      return;
    }
    const msg = buildQuoteWhatsAppMessage({
      customer,
      lines,
      quotationNumber: savedQuotation?.quotation_number,
      companyName: company.company_name,
    });
    window.open(whatsappLink(company.whatsapp_number, msg), '_blank', 'noopener,noreferrer');
  }

  async function handleSendEnquiry() {
    setActionError(null);
    setEnquirySuccess(null);

    if (lines.length === 0) {
      setActionError('Add at least one product before submitting an enquiry.');
      return;
    }
    if (!validateCustomerForm()) {
      setActionError('Please enter your name and a valid mobile number to send the enquiry.');
      return;
    }
    if (!isLiveDatabase) {
      setActionError(
        'Supabase is not connected (.env.local missing), so enquiries cannot be stored in PostgreSQL yet. You can still send your enquiry immediately via WhatsApp.',
      );
      return;
    }

    setBusyAction('enquiry');
    try {
      const summaryLines = lines.map((l, idx) => {
        const rate = l.product.price_per_kg ?? 0;
        return `${idx + 1}. ${formatDimensions(l.product)} (${formatThickness(l.product.thickness_mm)} mm) - ${formatWeight(l.weightKg)} kg @ ${formatINR(rate)}/kg = ${formatINR(lineSubtotal(l.weightKg, rate))}`;
      });
      const single = lines.length === 1 ? lines[0].product : null;
      const compiledMessage = [
        savedQuotation ? `Quotation Ref: ${savedQuotation.quotation_number}` : null,
        `Selected Products (${lines.length}):`,
        ...summaryLines,
        `Total Weight: ${formatWeight(totals.totalWeightKg)} kg | Est. Total: ${formatINR(totals.grandTotal)} (excl. GST)`,
        customer.notes.trim() ? `Notes: ${customer.notes.trim()}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      await submitEnquiry({
        customer_name: customer.name.trim(),
        company_name: customer.company.trim() || null,
        mobile: customer.phone.trim(),
        email: customer.email.trim() || null,
        product_type: 'Perforated Cable Tray',
        thickness_mm: single ? Number(single.thickness_mm) : null,
        width_mm: single ? single.width_mm : null,
        height_mm: single ? single.height_mm : null,
        required_weight_kg: totals.totalWeightKg,
        message: compiledMessage.slice(0, 2000),
        source: 'calculator',
      });
      setEnquirySuccess('Your quotation enquiry has been saved. Our sales team will contact you to confirm the final price.');
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to submit enquiry.'));
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="pb-20">
      {/* Header */}
      <section className="relative overflow-hidden bg-navy-950 py-14 text-white sm:py-16">
        <div className="industrial-grid-bg absolute inset-0" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent-500/40 bg-accent-500/15 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-accent-300">
            Online Quotation System
          </span>
          <h1 className="mt-3 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">
            SELECT YOUR PRODUCTS AND GET AN ESTIMATE
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-steel-200 sm:text-base">
            Pick the sizes you need. Enter the weight in kg. Get your estimate, download it and send it to us.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 pt-8 sm:px-6 lg:px-8">
        <RateBanner />

        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* LEFT: STEP 1-5 PRODUCT PICKER */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-steel-200 bg-white p-5 shadow-card sm:p-6">
              <div className="border-b border-steel-200 pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-accent-600">
                  Step 1 &amp; 2 — Choose Series
                </span>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase text-navy-900">
                  Select Height &amp; Sheet Thickness
                </h2>
              </div>

              {/* Height Tabs */}
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-steel-600">
                  1. Select Height Category
                </label>
                <div className="mt-2 grid grid-cols-3 gap-2.5 sm:flex sm:flex-wrap">
                  {categories.map((cat) => (
                    <button
                      key={cat.height}
                      type="button"
                      onClick={() => setSelectedHeight(cat.height)}
                      className={`rounded-lg px-4 py-2.5 font-display text-lg font-bold uppercase tracking-wide transition ${
                        selectedHeight === cat.height
                          ? 'bg-navy-900 text-white ring-2 ring-accent-500'
                          : 'border border-steel-300 bg-steel-50 text-navy-900 hover:border-navy-700'
                      }`}
                    >
                      {cat.height} mm
                    </button>
                  ))}
                </div>
              </div>

              {/* Thickness Tabs + Width Quick Filter */}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-steel-600">
                    2. Select Thickness
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2.5">
                    {(activeCategory?.thicknesses ?? [1.8, 2]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSelectedThickness(t)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 font-display text-lg font-bold uppercase tracking-wide transition ${
                          selectedThickness === t
                            ? 'bg-accent-500 text-white shadow-sm'
                            : 'border border-steel-300 bg-white text-navy-900 hover:border-navy-700'
                        }`}
                      >
                        <Layers className="h-4 w-4" />
                        {formatThickness(t)} mm
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="calc-width-search"
                    className="block text-xs font-semibold uppercase tracking-wider text-steel-600"
                  >
                    Quick Width Search (Optional)
                  </label>
                  <div className="relative mt-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
                    <input
                      id="calc-width-search"
                      type="text"
                      inputMode="numeric"
                      value={widthFilter}
                      onChange={(e) => setWidthFilter(e.target.value)}
                      placeholder="Filter width e.g. 300"
                      className="input-field pl-9"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Widths List */}
            <div className="rounded-2xl border border-steel-200 bg-steel-50 p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-steel-200 pb-3.5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-accent-600">
                    Step 3 &amp; 4 — Enter Weight in kg
                  </span>
                  <h3 className="font-display text-xl font-bold uppercase text-navy-900">
                    Height {selectedHeight} mm · Thickness {formatThickness(selectedThickness)} mm
                  </h3>
                </div>
                <span className="text-xs font-semibold text-steel-600">
                  {displayedProducts.length} Available Widths
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {displayedProducts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-steel-600">
                    No widths match &ldquo;{widthFilter}&rdquo; in {selectedHeight} mm /{' '}
                    {formatThickness(selectedThickness)} mm.
                  </p>
                ) : (
                  displayedProducts.map((product) => (
                    <CalculatorProductRow key={product.id} product={product} />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: QUOTATION SUMMARY, CUSTOMER FORM & PDF / WHATSAPP ACTIONS */}
          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-navy-900/20 bg-white shadow-lift">
              <div className="border-b border-navy-800 bg-navy-950 px-6 py-4 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent-400">
                      Quotation Summary
                    </span>
                    <h2 className="font-display text-2xl font-bold uppercase">Product Price Estimate</h2>
                  </div>
                  {lines.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearLines();
                        setSavedQuotation(null);
                      }}
                      className="text-xs font-semibold text-steel-300 underline hover:text-white"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] font-semibold tracking-wider text-amber-300">{ESTIMATE_STAMP}</p>
              </div>

              <div className="space-y-6 p-6">
                {/* Selected Lines */}
                {lines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-steel-300 bg-steel-50 p-6 text-center">
                    <FileText className="mx-auto h-8 w-8 text-steel-400" />
                    <p className="mt-2 text-sm font-semibold text-navy-900">Your quotation is currently empty</p>
                    <p className="mt-1 text-xs text-steel-600">
                      Enter a weight in kg on any cable tray size on the left and click <strong>Add</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lines.map((line) => {
                      const itemPrice = line.product.price_per_kg ?? 0;
                      const sub = lineSubtotal(line.weightKg, itemPrice);
                      return (
                        <div
                          key={line.product.id}
                          className="rounded-xl border border-steel-200 bg-steel-50/70 p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-display text-lg font-bold text-navy-900">
                                Perforated Cable Tray {formatDimensions(line.product)}
                              </div>
                              <div className="text-xs text-steel-600">
                                Thickness: <strong>{formatThickness(line.product.thickness_mm)} mm</strong> ·{' '}
                                {AVAILABILITY_LABELS[line.product.availability]}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                removeLine(line.product.id);
                                setSavedQuotation(null);
                              }}
                              className="rounded p-1 text-steel-400 transition hover:bg-red-50 hover:text-red-600"
                              aria-label={`Remove ${formatDimensions(line.product)}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-3 border-t border-steel-200/80 pt-2.5">
                            <div className="flex items-center gap-2">
                              <label
                                htmlFor={`summary-w-${line.product.id}`}
                                className="text-xs font-medium text-steel-600"
                              >
                                Weight:
                              </label>
                              <input
                                id={`summary-w-${line.product.id}`}
                                type="number"
                                inputMode="decimal"
                                step="0.001"
                                min="0.001"
                                max="100000"
                                value={line.weightKg}
                                onChange={(e) => {
                                  const w = parseWeight(e.target.value);
                                  if (w) {
                                    addOrUpdateLine(line.product, w, 'set');
                                    setSavedQuotation(null);
                                  }
                                }}
                                className="w-24 rounded border border-steel-300 bg-white px-2 py-1 text-xs font-semibold text-navy-900 focus:border-navy-700 focus:outline-none"
                              />
                              <span className="text-xs text-steel-500">
                                kg × {formatINR(itemPrice)}
                              </span>
                            </div>
                            <div className="text-right text-sm font-bold text-navy-900">{formatINR(sub)}</div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Totals Box */}
                    <div className="rounded-xl border border-navy-800 bg-navy-900 p-4 text-white">
                      <div className="flex items-center justify-between text-xs text-steel-300">
                        <span>Selected Configurations</span>
                        <span className="font-semibold text-white">{lines.length}</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-steel-300">
                        <span>Total Weight</span>
                        <span className="font-semibold text-white">{formatWeight(totals.totalWeightKg)} kg</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-steel-300">
                        <span>Pricing Basis</span>
                        <span className="font-semibold text-white">Product-wise per kg</span>
                      </div>
                      <div className="mt-3 flex items-baseline justify-between border-t border-white/15 pt-3">
                        <span className="font-display text-base font-bold uppercase tracking-wide text-steel-100">
                          Estimated Grand Total
                        </span>
                        <span className="font-display text-2xl font-extrabold text-accent-400">
                          {formatINR(totals.grandTotal)}
                        </span>
                      </div>
                      <div className="mt-1 text-right text-[11px] text-steel-400">
                        Excl. GST and applicable charges
                      </div>
                    </div>
                  </div>
                )}

                {/* Mandatory Pricing Disclaimer */}
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p>{PRICE_DISCLAIMER}</p>
                </div>

                {/* Customer Details */}
                <div className="space-y-3 border-t border-steel-200 pt-4">
                  <h3 className="font-display text-lg font-bold uppercase text-navy-900">
                    Your Contact Details (For PDF &amp; Enquiry)
                  </h3>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cust-name" className="mb-1 block text-xs font-semibold text-steel-700">
                        Customer Name <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="cust-name"
                        type="text"
                        value={customer.name}
                        onChange={(e) => setCustomer({ name: e.target.value })}
                        placeholder="Full name"
                        className="input-field py-2"
                      />
                      {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
                    </div>

                    <div>
                      <label htmlFor="cust-phone" className="mb-1 block text-xs font-semibold text-steel-700">
                        Mobile Number <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="cust-phone"
                        type="tel"
                        value={customer.phone}
                        onChange={(e) => setCustomer({ phone: e.target.value })}
                        placeholder="+91 98765 43210"
                        className="input-field py-2"
                      />
                      {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cust-email" className="mb-1 block text-xs font-semibold text-steel-700">
                        Email Address
                      </label>
                      <input
                        id="cust-email"
                        type="email"
                        value={customer.email}
                        onChange={(e) => setCustomer({ email: e.target.value })}
                        placeholder="you@company.com"
                        className="input-field py-2"
                      />
                      {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
                    </div>

                    <div>
                      <label htmlFor="cust-company" className="mb-1 block text-xs font-semibold text-steel-700">
                        Company Name
                      </label>
                      <input
                        id="cust-company"
                        type="text"
                        value={customer.company}
                        onChange={(e) => setCustomer({ company: e.target.value })}
                        placeholder="Optional"
                        className="input-field py-2"
                      />
                      {errors.company && <p className="mt-1 text-xs text-red-600">{errors.company}</p>}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cust-notes" className="mb-1 block text-xs font-semibold text-steel-700">
                      Additional Notes / Delivery City
                    </label>
                    <textarea
                      id="cust-notes"
                      rows={2}
                      value={customer.notes}
                      onChange={(e) => setCustomer({ notes: e.target.value })}
                      placeholder="Optional remarks for our sales team"
                      className="input-field py-2"
                    />
                    {errors.notes && <p className="mt-1 text-xs text-red-600">{errors.notes}</p>}
                  </div>
                </div>

                {/* Saved Quotation Banner */}
                {savedQuotation && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <div className="flex-1">
                        <div className="font-bold">
                          Quotation Saved: {savedQuotation.quotation_number}
                        </div>
                        <p className="mt-0.5 text-emerald-800">
                          Saved with per-product price snapshots — Total {formatINR(savedQuotation.grand_total)}.
                        </p>
                        <button
                          type="button"
                          onClick={handleRedownloadSavedPdf}
                          className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-800 underline hover:text-emerald-950"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download PDF Again
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {enquirySuccess && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{enquirySuccess}</span>
                  </div>
                )}

                {actionError && (
                  <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <span>{actionError}</span>
                    </div>
                    {!isLiveDatabase && (
                      <div className="mt-2.5 flex flex-wrap gap-2 pl-6">
                        <button
                          type="button"
                          onClick={handleDownloadDraftPdf}
                          disabled={busyAction !== null}
                          className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                        >
                          {busyAction === 'draft_pdf' ? 'Generating PDF...' : 'Download Unsaved Draft PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={openSetupModal}
                          className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900"
                        >
                          <Database className="h-3.5 w-3.5" />
                          Supabase Setup Guide
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Primary Actions */}
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveAndDownloadPdf}
                    disabled={busyAction !== null || lines.length === 0}
                    className="btn-primary w-full py-3 text-sm"
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {busyAction === 'pdf'
                        ? 'Saving & Generating PDF...'
                        : 'Generate & Download PDF Quotation'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleWhatsAppEnquiry}
                    disabled={lines.length === 0}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Send Quotation on WhatsApp</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleSendEnquiry}
                      disabled={busyAction !== null || lines.length === 0}
                      className="btn-navy py-2.5 text-xs"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{busyAction === 'enquiry' ? 'Sending...' : 'Send Enquiry'}</span>
                    </button>

                    <a href={telLink(company.phone)} className="btn-outline py-2.5 text-xs">
                      <Phone className="h-3.5 w-3.5 text-accent-600" />
                      <span>Call Now</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

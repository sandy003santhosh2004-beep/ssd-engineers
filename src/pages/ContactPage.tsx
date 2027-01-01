import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { submitEnquiry } from '../lib/api';
import { groupByHeight, uniqueSorted } from '../lib/catalogue';
import { formatThickness } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import {
  hasErrors,
  validateEmail,
  validateMaxLength,
  validateName,
  validateOptionalNumber,
  validatePhone,
  type FieldErrors,
} from '../lib/validation';
import { telLink, whatsappLink } from '../lib/whatsapp';

type ContactField =
  | 'customer_name'
  | 'company_name'
  | 'mobile'
  | 'email'
  | 'product_type'
  | 'thickness_mm'
  | 'width_mm'
  | 'height_mm'
  | 'required_weight_kg'
  | 'message';

interface ContactFormState {
  customer_name: string;
  company_name: string;
  mobile: string;
  email: string;
  product_type: string;
  thickness_mm: string;
  width_mm: string;
  height_mm: string;
  required_weight_kg: string;
  message: string;
}

const INITIAL_FORM: ContactFormState = {
  customer_name: '',
  company_name: '',
  mobile: '',
  email: '',
  product_type: 'Perforated Cable Tray',
  thickness_mm: '',
  width_mm: '',
  height_mm: '',
  required_weight_kg: '',
  message: '',
};

export function ContactPage() {
  const { products, company, isLiveDatabase, openSetupModal } = useAppData();
  const [form, setForm] = useState<ContactFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FieldErrors<ContactField>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [lastSubmitAt, setLastSubmitAt] = useState(0);

  const heights = useMemo(() => groupByHeight(products).map((c) => c.height), [products]);
  const widths = useMemo(() => uniqueSorted(products.map((p) => p.width_mm)), [products]);
  const thicknesses = useMemo(() => uniqueSorted(products.map((p) => Number(p.thickness_mm))), [products]);

  function setField<K extends keyof ContactFormState>(key: K, value: ContactFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  function validateForm(): boolean {
    const next: FieldErrors<ContactField> = {
      customer_name: validateName(form.customer_name),
      company_name: validateMaxLength(form.company_name, 160, 'Company name'),
      mobile: validatePhone(form.mobile, true),
      email: validateEmail(form.email, false),
      product_type:
        form.product_type.trim().length < 2
          ? 'Product type is required.'
          : validateMaxLength(form.product_type, 120, 'Product type'),
      thickness_mm: validateOptionalNumber(form.thickness_mm, {
        min: 0.5,
        max: 10,
        label: 'Thickness (mm)',
      }),
      width_mm: validateOptionalNumber(form.width_mm, {
        min: 10,
        max: 3000,
        label: 'Width (mm)',
      }),
      height_mm: validateOptionalNumber(form.height_mm, {
        min: 10,
        max: 1000,
        label: 'Height (mm)',
      }),
      required_weight_kg: validateOptionalNumber(form.required_weight_kg, {
        min: 0.001,
        max: 1000000,
        label: 'Required weight (kg)',
      }),
      message: validateMaxLength(form.message, 2000, 'Additional message'),
    };
    setErrors(next);
    return !hasErrors(next);
  }

  function buildContactWhatsAppText(): string {
    return [
      `Hello ${company.company_name}, I have a product enquiry:`,
      `Name: ${form.customer_name.trim() || '-'}`,
      form.company_name.trim() ? `Company: ${form.company_name.trim()}` : null,
      `Mobile: ${form.mobile.trim() || '-'}`,
      form.email.trim() ? `Email: ${form.email.trim()}` : null,
      `Product Type: ${form.product_type.trim() || 'Perforated Cable Tray'}`,
      form.width_mm || form.height_mm || form.thickness_mm
        ? `Specification: Width ${form.width_mm || '-'} mm × Height ${form.height_mm || '-'} mm | Thickness ${form.thickness_mm || '-'} mm`
        : null,
      form.required_weight_kg ? `Required Weight: ${form.required_weight_kg} kg` : null,
      form.message.trim() ? `Message: ${form.message.trim()}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmittedOk(false);

    // Anti-spam honeypot: bots filling the hidden field are silently ignored
    if (honeypot.trim() !== '') {
      setSubmittedOk(true);
      setForm(INITIAL_FORM);
      return;
    }

    if (Date.now() - lastSubmitAt < 10_000) {
      setSubmitError('Please wait a few seconds before submitting another enquiry.');
      return;
    }

    if (!validateForm()) return;

    if (!isLiveDatabase) {
      setSubmitError(
        'Supabase is not connected (.env.local missing), so form submissions cannot be saved to PostgreSQL yet. Configure Supabase or send this enquiry directly on WhatsApp below.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitEnquiry({
        customer_name: form.customer_name.trim(),
        company_name: form.company_name.trim() || null,
        mobile: form.mobile.trim(),
        email: form.email.trim() || null,
        product_type: form.product_type.trim(),
        thickness_mm: form.thickness_mm.trim() ? Number(form.thickness_mm) : null,
        width_mm: form.width_mm.trim() ? Math.round(Number(form.width_mm)) : null,
        height_mm: form.height_mm.trim() ? Math.round(Number(form.height_mm)) : null,
        required_weight_kg: form.required_weight_kg.trim() ? Number(form.required_weight_kg) : null,
        message: form.message.trim() || null,
        source: 'contact_form',
      });
      setSubmittedOk(true);
      setLastSubmitAt(Date.now());
      setForm(INITIAL_FORM);
    } catch (err) {
      setSubmitError(errorMessage(err, 'Failed to submit your enquiry. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pb-20">
      {/* Header */}
      <section className="relative overflow-hidden bg-navy-950 py-14 text-white sm:py-16">
        <div className="industrial-grid-bg absolute inset-0" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-400">
            Direct Sales &amp; Custom Manufacturing Enquiries
          </span>
          <h1 className="mt-2 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">
            CONTACT {company.company_name.toUpperCase()}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-steel-200 sm:text-base">
            Send us your perforated cable tray specifications, required dimensions, or custom sheet-metal fabrication
            enquiries.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Left: Company Contact Card */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-navy-800 bg-navy-950 p-7 text-white shadow-lift">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-accent-400">
                Manufacturer Contact
              </span>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase">{company.company_name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-steel-300">
                Perforated Cable Tray &amp; Metal Sheet Manufacturing for Industrial Cable Management.
              </p>

              <div className="mt-6 space-y-4 border-t border-white/10 pt-6 text-sm">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-accent-400">
                    <Phone className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-xs uppercase tracking-wider text-steel-400">Phone</div>
                    <a
                      href={telLink(company.phone)}
                      className="mt-0.5 block text-base font-bold text-white hover:text-accent-400"
                    >
                      {company.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <MessageCircle className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-xs uppercase tracking-wider text-steel-400">WhatsApp</div>
                    <a
                      href={whatsappLink(company.whatsapp_number, buildContactWhatsAppText())}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 block text-base font-bold text-white hover:text-emerald-300"
                    >
                      {company.whatsapp_number}
                    </a>
                  </div>
                </div>

                {company.email && (
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-accent-400">
                      <Mail className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-xs uppercase tracking-wider text-steel-400">Email</div>
                      <a
                        href={`mailto:${company.email}`}
                        className="mt-0.5 block text-base font-semibold text-white hover:text-accent-400"
                      >
                        {company.email}
                      </a>
                    </div>
                  </div>
                )}

                {company.address && (
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-accent-400">
                      <MapPin className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-xs uppercase tracking-wider text-steel-400">Address</div>
                      <p className="mt-0.5 text-sm leading-relaxed text-steel-200">{company.address}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-6">
                <a href={telLink(company.phone)} className="btn-primary py-2.5 text-xs">
                  <Phone className="h-4 w-4" />
                  <span>Call Now</span>
                </a>
                <a
                  href={whatsappLink(company.whatsapp_number, buildContactWhatsAppText())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>WhatsApp Us</span>
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-steel-200 bg-steel-50 p-5 text-xs leading-relaxed text-steel-700">
              <div className="font-display text-base font-bold uppercase text-navy-900">
                Standard &amp; Custom Configurations
              </div>
              <p className="mt-1.5">
                Standard catalogue heights: <strong>{heights.join(', ')} mm</strong> · Thicknesses:{' '}
                <strong>{thicknesses.map(formatThickness).join(' & ')} mm</strong> · Widths:{' '}
                <strong>
                  {widths[0] ?? 50} mm – {widths[widths.length - 1] ?? 1000} mm
                </strong>
                . You may also enter custom dimensions in the enquiry form for non-standard requirements.
              </p>
            </div>
          </div>

          {/* Right: 10-Field Enquiry Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl border border-steel-200 bg-white p-6 shadow-card sm:p-8"
            >
              <span className="section-eyebrow">Product &amp; Custom Enquiry</span>
              <h2 className="mt-1 font-display text-3xl font-bold uppercase text-navy-900">Send Us Your Enquiry</h2>
              <p className="mt-1 text-sm text-steel-600">
                Complete the specification fields below and our sales team will respond with pricing and lead time.
              </p>

              {submittedOk && (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <div className="font-bold">Enquiry Submitted Successfully</div>
                    <p className="mt-0.5 text-xs text-emerald-800">
                      Thank you for contacting {company.company_name}. Your requirement has been logged for our team.
                    </p>
                  </div>
                </div>
              )}

              {submitError && (
                <div className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{submitError}</span>
                  </div>
                  {!isLiveDatabase && (
                    <div className="mt-3 flex flex-wrap gap-2 pl-6">
                      <a
                        href={whatsappLink(company.whatsapp_number, buildContactWhatsAppText())}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send via WhatsApp Now
                      </a>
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

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {/* Invisible anti-spam honeypot field */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="enq-website">Leave this field blank</label>
                  <input
                    id="enq-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>
                {/* 1. Customer Name */}
                <div>
                  <label htmlFor="enq-name" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Customer Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="enq-name"
                    type="text"
                    required
                    value={form.customer_name}
                    onChange={(e) => setField('customer_name', e.target.value)}
                    placeholder="Your full name"
                    className="input-field"
                  />
                  {errors.customer_name && <p className="mt-1 text-xs text-red-600">{errors.customer_name}</p>}
                </div>

                {/* 2. Company Name */}
                <div>
                  <label htmlFor="enq-company" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Company Name
                  </label>
                  <input
                    id="enq-company"
                    type="text"
                    value={form.company_name}
                    onChange={(e) => setField('company_name', e.target.value)}
                    placeholder="Organization / firm name"
                    className="input-field"
                  />
                  {errors.company_name && <p className="mt-1 text-xs text-red-600">{errors.company_name}</p>}
                </div>

                {/* 3. Mobile Number */}
                <div>
                  <label htmlFor="enq-mobile" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="enq-mobile"
                    type="tel"
                    required
                    value={form.mobile}
                    onChange={(e) => setField('mobile', e.target.value)}
                    placeholder="+91 98765 43210"
                    className="input-field"
                  />
                  {errors.mobile && <p className="mt-1 text-xs text-red-600">{errors.mobile}</p>}
                </div>

                {/* 4. Email */}
                <div>
                  <label htmlFor="enq-email" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Email
                  </label>
                  <input
                    id="enq-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                    placeholder="you@company.com"
                    className="input-field"
                  />
                  {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
                </div>

                {/* 5. Product Type */}
                <div>
                  <label htmlFor="enq-product" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Product Type <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="enq-product"
                    value={form.product_type}
                    onChange={(e) => setField('product_type', e.target.value)}
                    className="input-field"
                  >
                    <option value="Perforated Cable Tray">Perforated Cable Tray</option>
                    <option value="Custom Perforated Cable Tray">Custom Perforated Cable Tray</option>
                  </select>
                  {errors.product_type && <p className="mt-1 text-xs text-red-600">{errors.product_type}</p>}
                </div>

                {/* 6. Thickness */}
                <div>
                  <label
                    htmlFor="enq-thickness"
                    className="mb-1.5 block text-xs font-semibold uppercase text-steel-700"
                  >
                    Thickness (mm)
                  </label>
                  <input
                    id="enq-thickness"
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="10"
                    list="thickness-options"
                    value={form.thickness_mm}
                    onChange={(e) => setField('thickness_mm', e.target.value)}
                    placeholder="1.8 or 2"
                    className="input-field"
                  />
                  <datalist id="thickness-options">
                    {thicknesses.map((t) => (
                      <option key={t} value={formatThickness(t)} />
                    ))}
                  </datalist>
                  {errors.thickness_mm && <p className="mt-1 text-xs text-red-600">{errors.thickness_mm}</p>}
                </div>

                {/* 7. Width */}
                <div>
                  <label htmlFor="enq-width" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Width (mm)
                  </label>
                  <input
                    id="enq-width"
                    type="number"
                    step="1"
                    min="10"
                    max="3000"
                    list="width-options"
                    value={form.width_mm}
                    onChange={(e) => setField('width_mm', e.target.value)}
                    placeholder="50 to 1000"
                    className="input-field"
                  />
                  <datalist id="width-options">
                    {widths.map((w) => (
                      <option key={w} value={w} />
                    ))}
                  </datalist>
                  {errors.width_mm && <p className="mt-1 text-xs text-red-600">{errors.width_mm}</p>}
                </div>

                {/* 8. Height */}
                <div>
                  <label htmlFor="enq-height" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Height (mm)
                  </label>
                  <input
                    id="enq-height"
                    type="number"
                    step="1"
                    min="10"
                    max="1000"
                    list="height-options"
                    value={form.height_mm}
                    onChange={(e) => setField('height_mm', e.target.value)}
                    placeholder="50, 75 or 100"
                    className="input-field"
                  />
                  <datalist id="height-options">
                    {heights.map((h) => (
                      <option key={h} value={h} />
                    ))}
                  </datalist>
                  {errors.height_mm && <p className="mt-1 text-xs text-red-600">{errors.height_mm}</p>}
                </div>

                {/* 9. Required Weight */}
                <div className="sm:col-span-2">
                  <label htmlFor="enq-weight" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Required Weight (kg)
                  </label>
                  <input
                    id="enq-weight"
                    type="number"
                    step="0.001"
                    min="0.001"
                    max="1000000"
                    value={form.required_weight_kg}
                    onChange={(e) => setField('required_weight_kg', e.target.value)}
                    placeholder="Estimated total weight in kg"
                    className="input-field"
                  />
                  {errors.required_weight_kg && (
                    <p className="mt-1 text-xs text-red-600">{errors.required_weight_kg}</p>
                  )}
                </div>

                {/* 10. Additional Message */}
                <div className="sm:col-span-2">
                  <label htmlFor="enq-message" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                    Additional Message
                  </label>
                  <textarea
                    id="enq-message"
                    rows={4}
                    value={form.message}
                    onChange={(e) => setField('message', e.target.value)}
                    placeholder="Share multiple sizes, project schedule, delivery location, or custom requirements..."
                    className="input-field"
                  />
                  {errors.message && <p className="mt-1 text-xs text-red-600">{errors.message}</p>}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button type="submit" disabled={submitting} className="btn-primary px-7 py-3">
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Submitting Enquiry...' : 'Submit Enquiry'}</span>
                </button>

                <a
                  href={whatsappLink(company.whatsapp_number, buildContactWhatsAppText())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline px-5 py-3"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  <span>Send on WhatsApp</span>
                </a>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

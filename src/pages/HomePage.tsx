import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  FileText,
  Factory,
  IndianRupee,
  Layers,
  MessageCircle,
  Phone,
  Ruler,
  Settings2,
  Wrench,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { groupByHeight, uniqueSorted } from '../lib/catalogue';
import { formatThickness } from '../lib/format';
import { RUNNING_METER_NOTE } from '../lib/pdf';
import { getHeightCategoryImage } from '../lib/seedSpec';
import { telLink, whatsappLink } from '../lib/whatsapp';

const WHY_CHOOSE_ITEMS = [
  {
    icon: Ruler,
    title: 'Multiple Cable Tray Dimensions',
    description:
      'Perforated cable trays available across multiple height series and width configurations from 50 mm up to 1000 mm.',
  },
  {
    icon: Layers,
    title: 'Available Thickness Options',
    description:
      'Manufactured in 1.8 mm and 2 mm sheet thickness options across every width configuration to suit your routing requirements.',
  },
  {
    icon: Factory,
    title: 'Manufacturing-Focused Product Range',
    description:
      'Dedicated focus on sheet-metal processing and perforated cable tray fabrication for industrial cable management.',
  },
  {
    icon: Settings2,
    title: 'Custom Product Enquiries',
    description:
      'Structured enquiry handling for custom dimensions, project schedules, and specific industrial installation needs.',
  },
  {
    icon: IndianRupee,
    title: 'Product-Wise Pricing',
    description:
      'Transparent weight-based online price estimation calculated independently from each product configuration’s price per kilogram.',
  },
  {
    icon: Phone,
    title: 'Direct Manufacturer Communication',
    description:
      'Communicate directly with our team via phone, WhatsApp, or online quotation enquiry for final confirmation and dispatch.',
  },
];

const MANUFACTURING_PREVIEW = [
  { step: '01', title: 'Metal Sheet Preparation', image: '/images/sheet-preparation.jpg' },
  { step: '02', title: 'Sheet Metal Cutting', image: '/images/sheet-cutting.jpg' },
  { step: '03', title: 'Perforation', image: '/images/perforation.jpg' },
  { step: '04', title: 'Metal Bending', image: '/images/bending.jpg' },
  { step: '05', title: 'Cable Tray Fabrication', image: '/images/fabrication.jpg' },
  { step: '06', title: 'Product Inspection', image: '/images/inspection.jpg' },
];

export function HomePage() {
  const { products, company } = useAppData();

  const categories = useMemo(() => groupByHeight(products), [products]);
  const allWidths = useMemo(() => uniqueSorted(products.map((p) => p.width_mm)), [products]);
  const allThicknesses = useMemo(() => uniqueSorted(products.map((p) => Number(p.thickness_mm))), [products]);

  const minWidth = allWidths[0] ?? 50;
  const maxWidth = allWidths[allWidths.length - 1] ?? 1000;

  return (
    <div>
      {/* 1. HERO BANNER */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <img
          src="/images/hero-cable-trays.jpg"
          alt="Overhead perforated cable trays installed in an industrial facility"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/90 to-navy-950/55" />
        <div className="industrial-grid-bg absolute inset-0" />

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="animate-fade-up lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-accent-500/40 bg-accent-500/15 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.18em] text-accent-300">
                <span className="h-2 w-2 rounded-full bg-accent-400" />
                Perforated Cable Tray Manufacturing
              </div>

              <h1 className="mt-5 font-display text-4xl font-extrabold uppercase leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
                PRECISION ENGINEERED CABLE TRAY SOLUTIONS
              </h1>

              <p className="mt-4 font-display text-xl font-semibold tracking-wide text-accent-300 sm:text-2xl">
                Quality Perforated Cable Trays for Industrial Cable Management.
              </p>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-steel-200 sm:text-lg">
                {company.company_name} specializes in manufacturing perforated cable trays in multiple dimensions and
                thicknesses to meet industrial requirements.
              </p>

              <div className="mt-8 flex flex-wrap gap-3.5">
                <Link to="/products" className="btn-primary px-6 py-3 text-base">
                  <span>Explore Products</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/calculator"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-white/25 bg-white/10 px-6 py-3 text-base font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  <Calculator className="h-4 w-4 text-accent-400" />
                  <span>Calculate Price</span>
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-steel-500/50 bg-navy-900/80 px-6 py-3 text-base font-semibold text-steel-100 transition hover:border-white/50 hover:text-white"
                >
                  <span>Contact Us</span>
                </Link>
              </div>
            </div>

            {/* Specification & Quotation Panel */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-navy-900/85 p-6 shadow-2xl backdrop-blur-md sm:p-7">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-steel-300">
                    Online Quotation System
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/15 px-2.5 py-0.5 text-xs font-semibold text-accent-300 ring-1 ring-accent-400/30">
                    Product-Wise Pricing
                  </span>
                </div>

                <div className="mt-4">
                  <div className="font-display text-3xl font-extrabold uppercase text-white sm:text-4xl">
                    Per-Product <span className="text-accent-400">Weight Estimates</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-steel-300">
                    Select individual cable tray dimensions, enter required weight in kg, and download an instant PDF
                    quotation calculated from each product&apos;s price per kg.
                  </p>
                </div>

                <p className="mt-4 rounded-lg border border-white/10 bg-navy-950/70 p-3 text-xs leading-relaxed text-steel-200">
                  {RUNNING_METER_NOTE}
                </p>

                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-5 text-center">
                  <div className="rounded-lg bg-white/5 p-2.5">
                    <div className="font-display text-2xl font-bold text-white">{categories.length}</div>
                    <div className="text-[11px] text-steel-300">Height Series</div>
                  </div>
                  <div className="rounded-lg bg-white/5 p-2.5">
                    <div className="font-display text-2xl font-bold text-white">
                      {allThicknesses.map(formatThickness).join(' & ')} mm
                    </div>
                    <div className="text-[11px] text-steel-300">Thicknesses</div>
                  </div>
                  <div className="rounded-lg bg-white/5 p-2.5">
                    <div className="font-display text-2xl font-bold text-white">
                      {minWidth}–{maxWidth}
                    </div>
                    <div className="text-[11px] text-steel-300">Widths (mm)</div>
                  </div>
                </div>

                <Link to="/calculator" className="btn-primary mt-5 w-full py-3">
                  <FileText className="h-4 w-4" />
                  <span>Generate Instant Price Estimate</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ABOUT PRIMELINE TRAYS */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-2xl border border-steel-200 shadow-lift">
                <img
                  src="/images/finished-trays.jpg"
                  alt="Stacked galvanized perforated cable trays ready in warehouse"
                  className="aspect-[3/2] w-full object-cover"
                />
                <div className="border-t border-steel-200 bg-navy-900 px-5 py-3.5 text-xs text-steel-200">
                  Perforated cable tray sections manufactured across multiple width and height configurations.
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <span className="section-eyebrow">Company Overview</span>
              <h2 className="section-heading mt-2">About {company.company_name}</h2>
              <p className="mt-4 text-base leading-relaxed text-steel-700">
                {company.company_name} specializes in manufacturing perforated cable trays and metal sheet products for
                industrial cable management applications. We offer different dimensions and material thicknesses to
                support various installation requirements.
              </p>

              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                  'Perforated cable tray manufacturing',
                  'Multiple product dimensions',
                  '1.8 mm and 2 mm sheet thickness',
                  `Width configurations from ${minWidth} mm to ${maxWidth} mm`,
                  'Industrial product enquiries',
                  'Custom manufacturing enquiries',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm font-medium text-navy-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/about" className="btn-navy">
                  <span>Learn More About Us</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/contact" className="btn-outline">
                  <span>Submit Custom Enquiry</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. PRODUCT CATEGORIES */}
      <section className="border-y border-steel-200 bg-steel-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="section-eyebrow">Perforated Cable Trays</span>
              <h2 className="section-heading mt-2">Explore Our Height Categories</h2>
              <p className="mt-2 max-w-2xl text-sm text-steel-600 sm:text-base">
                Browse our perforated cable tray range organized by side-rail height, with selectable 1.8 mm and 2 mm
                material thicknesses.
              </p>
            </div>
            <Link to="/products" className="btn-outline shrink-0">
              <span>View Full Catalogue</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {categories.map((cat) => (
              <div
                key={cat.height}
                className="group flex flex-col overflow-hidden rounded-2xl border border-steel-200 bg-white shadow-card transition duration-200 hover:-translate-y-1 hover:border-navy-700/40 hover:shadow-lift"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-steel-100">
                  <img
                    src={getHeightCategoryImage(cat.height)}
                    alt={`${cat.height} mm height perforated cable tray`}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-4 top-4 rounded-md bg-navy-950/90 px-3 py-1 font-display text-lg font-bold uppercase tracking-wider text-white ring-1 ring-accent-500/60">
                    {cat.height} MM HEIGHT
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="font-display text-2xl font-bold uppercase text-navy-900">
                      {cat.height} mm Height Series
                    </h3>
                    <p className="mt-1 text-sm text-steel-600">
                      Widths from {cat.widths[0]} mm to {cat.widths[cat.widths.length - 1]} mm
                    </p>

                    <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-steel-50 p-3 text-xs ring-1 ring-steel-200/80">
                      <div>
                        <dt className="text-steel-500">Thicknesses</dt>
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

                  <Link to={`/products?height=${cat.height}`} className="btn-navy mt-5 w-full">
                    <span>View Products</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. PRODUCT HIGHLIGHTS */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="section-eyebrow">Technical Range</span>
            <h2 className="section-heading mt-2">Product Highlights &amp; Specifications</h2>
            <p className="mt-2 text-sm text-steel-600 sm:text-base">
              Standardized perforated U-channel cable trays engineered for ventilated power and control cable routing.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-4">
            <div className="rounded-xl border border-steel-200 bg-white p-6 shadow-card">
              <Ruler className="h-7 w-7 text-accent-500" />
              <div className="mt-4 font-display text-3xl font-extrabold text-navy-900">
                {minWidth} – {maxWidth} mm
              </div>
              <div className="mt-1 text-sm font-semibold text-navy-900">Width Range</div>
              <p className="mt-2 text-xs leading-relaxed text-steel-600">
                Comprehensive width increments supporting compact control runs through heavy multi-cable industrial
                trunks.
              </p>
            </div>

            <div className="rounded-xl border border-steel-200 bg-white p-6 shadow-card">
              <Layers className="h-7 w-7 text-accent-500" />
              <div className="mt-4 font-display text-3xl font-extrabold text-navy-900">
                {categories.map((c) => c.height).join(' / ')} mm
              </div>
              <div className="mt-1 text-sm font-semibold text-navy-900">Side-Rail Heights</div>
              <p className="mt-2 text-xs leading-relaxed text-steel-600">
                Organized height categories so engineers and buyers can match cable fill depth accurately.
              </p>
            </div>

            <div className="rounded-xl border border-steel-200 bg-white p-6 shadow-card">
              <Wrench className="h-7 w-7 text-accent-500" />
              <div className="mt-4 font-display text-3xl font-extrabold text-navy-900">
                {allThicknesses.map(formatThickness).join(' & ')} mm
              </div>
              <div className="mt-1 text-sm font-semibold text-navy-900">Sheet Thicknesses</div>
              <p className="mt-2 text-xs leading-relaxed text-steel-600">
                Every confirmed width configuration is offered in both 1.8 mm and 2 mm material thickness options.
              </p>
            </div>

            <div className="rounded-xl border border-navy-800 bg-navy-900 p-6 text-white shadow-card">
              <IndianRupee className="h-7 w-7 text-accent-400" />
              <div className="mt-4 font-display text-3xl font-extrabold text-accent-400">
                Per-Product
              </div>
              <div className="mt-1 text-sm font-semibold text-white">Independent Pricing</div>
              <p className="mt-2 text-xs leading-relaxed text-steel-300">
                Calculate indicative subtotals online by entering required weight in kg for each configuration, and
                download an instant PDF estimate.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. MANUFACTURING CAPABILITIES */}
      <section className="bg-navy-950 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-400">
                Sheet-Metal Workflow
              </span>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase tracking-tight text-white sm:text-4xl">
                Manufacturing Capabilities
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-steel-300 sm:text-base">
                From raw sheet preparation and perforation punching to channel bending, fabrication, and dimensional
                inspection.
              </p>
            </div>
            <Link
              to="/manufacturing"
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <span>View Full Process</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MANUFACTURING_PREVIEW.map((item) => (
              <Link
                key={item.step}
                to="/manufacturing"
                className="group relative overflow-hidden rounded-xl border border-white/10 bg-navy-900"
              >
                <div className="aspect-[3/2] overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center gap-3 p-4">
                  <span className="font-display text-xl font-extrabold text-accent-400">{item.step}</span>
                  <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white">{item.title}</h3>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. WHY CHOOSE US */}
      <section className="perforated-pattern py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="section-eyebrow">Industrial Advantage</span>
            <h2 className="section-heading mt-2">Why Choose {company.company_name}</h2>
            <p className="mt-2 text-sm text-steel-600 sm:text-base">
              Practical dimension coverage, straightforward weight-based estimation, and direct communication with the
              manufacturer.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {WHY_CHOOSE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-steel-200 bg-white p-6 shadow-card transition hover:border-navy-700/40"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-navy-900 text-accent-400">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-xl font-bold uppercase text-navy-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-steel-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. ONLINE QUOTATION CTA */}
      <section className="px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl border border-navy-800 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white shadow-lift">
          <div className="grid items-center gap-8 p-8 sm:p-12 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-400">
                Online Quotation System
              </span>
              <h2 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-4xl">
                Select Your Cable Tray Sizes &amp; Download an Instant PDF Estimate
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-steel-200 sm:text-base">
                Choose from our height and thickness series, enter required weights in kilograms, calculate your
                indicative product-wise subtotals, download a formatted PDF quotation, and share directly via WhatsApp.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-4 lg:justify-end">
              <Link to="/calculator" className="btn-primary px-6 py-3.5 text-base">
                <Calculator className="h-5 w-5" />
                <span>Open Price Calculator</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. CONTACT INFORMATION */}
      <section className="border-t border-steel-200 bg-steel-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="section-eyebrow">Direct Manufacturer Contact</span>
              <h2 className="section-heading mt-2">Discuss Your Cable Tray Requirements</h2>
              <p className="mt-3 max-w-xl text-sm text-steel-600 sm:text-base">
                Reach out to {company.company_name} for standard perforated cable tray orders, bulk industrial enquiries,
                or custom sheet-metal dimensions.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
              <a href={telLink(company.phone)} className="btn-navy px-5 py-3">
                <Phone className="h-4 w-4 text-accent-400" />
                <span>Call {company.phone}</span>
              </a>
              <a
                href={whatsappLink(
                  company.whatsapp_number,
                  `Hello ${company.company_name}, I would like to enquire about perforated cable trays.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Enquiry</span>
              </a>
              <Link to="/contact" className="btn-outline px-5 py-3">
                <span>Enquiry Form</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

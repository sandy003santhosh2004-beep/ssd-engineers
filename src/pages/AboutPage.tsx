import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Factory,
  Layers,
  MessageSquare,
  Ruler,
  Settings2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { groupByHeight, uniqueSorted } from '../lib/catalogue';
import { formatThickness } from '../lib/format';

const ABOUT_HIGHLIGHTS = [
  {
    icon: Factory,
    title: 'Perforated Cable Tray Manufacturing',
    detail:
      'Focused production of perforated U-channel cable trays designed for organized routing and ventilation of industrial power and control cables.',
  },
  {
    icon: Ruler,
    title: 'Multiple Product Dimensions',
    detail:
      'Confirmed side-rail height series in 50 mm, 75 mm, and 100 mm paired with structured width increments to suit diverse cable tray layouts.',
  },
  {
    icon: Layers,
    title: '1.8 mm and 2 mm Thickness',
    detail:
      'Every standard width configuration in our catalogue is offered in both 1.8 mm and 2 mm sheet thickness options.',
  },
  {
    icon: Settings2,
    title: 'Width Configurations from 50 mm to 1000 mm',
    detail:
      'Spanning compact 50 mm trays up to wide 1000 mm trunking trays across our height categories.',
  },
  {
    icon: MessageSquare,
    title: 'Industrial Product Enquiries',
    detail:
      'Dedicated handling for contractor, electrical panel, plant maintenance, and industrial infrastructure cable tray requirements.',
  },
  {
    icon: CheckCircle2,
    title: 'Custom Manufacturing Enquiries',
    detail:
      'Direct enquiry support for custom sheet-metal dimensions and non-standard perforated tray specifications.',
  },
];

export function AboutPage() {
  const { products, company } = useAppData();
  const categories = groupByHeight(products);
  const thicknesses = uniqueSorted(products.map((p) => Number(p.thickness_mm)));
  const widths = uniqueSorted(products.map((p) => p.width_mm));

  return (
    <div>
      {/* Page Hero */}
      <section className="relative overflow-hidden bg-navy-950 py-16 text-white sm:py-20">
        <div className="industrial-grid-bg absolute inset-0" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-400">
            Sheet-Metal &amp; Cable Management
          </span>
          <h1 className="mt-2 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">
            ABOUT {company.company_name.toUpperCase()}
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-steel-200 sm:text-lg">
            {company.company_name} specializes in manufacturing perforated cable trays and metal sheet products for
            industrial cable management applications. We offer different dimensions and material thicknesses to support
            various installation requirements.
          </p>
        </div>
      </section>

      {/* Main Overview + Factory & Product Photographs */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <span className="section-eyebrow">What We Manufacture</span>
              <h2 className="section-heading">Perforated Cable Trays Built for Industrial Installations</h2>
              <p className="text-base leading-relaxed text-steel-700">
                {company.company_name} focuses on clean, consistent sheet-metal fabrication for industrial cable tray
                systems. Our perforated cable trays feature punched base slots for heat dissipation, moisture drainage,
                and convenient cable tie-down points along overhead or wall-mounted cable runs.
              </p>
              <p className="text-base leading-relaxed text-steel-700">
                Customers can browse our full dimension range online, check the active material rate per kilogram, build
                a multi-size weight-based price estimate, download a PDF quotation, and connect directly with our sales
                team to confirm final pricing and delivery timelines.
              </p>

              {/* Verified Specification Summary */}
              <div className="grid grid-cols-3 gap-3 pt-3">
                <div className="rounded-xl border border-steel-200 bg-steel-50 p-4">
                  <div className="text-xs font-medium text-steel-500">Heights</div>
                  <div className="mt-1 font-display text-2xl font-bold text-navy-900">
                    {categories.map((c) => c.height).join(', ')} mm
                  </div>
                </div>
                <div className="rounded-xl border border-steel-200 bg-steel-50 p-4">
                  <div className="text-xs font-medium text-steel-500">Thicknesses</div>
                  <div className="mt-1 font-display text-2xl font-bold text-navy-900">
                    {thicknesses.map(formatThickness).join(' & ')} mm
                  </div>
                </div>
                <div className="rounded-xl border border-steel-200 bg-steel-50 p-4">
                  <div className="text-xs font-medium text-steel-500">Widths</div>
                  <div className="mt-1 font-display text-2xl font-bold text-navy-900">
                    {widths[0] ?? 50}–{widths[widths.length - 1] ?? 1000} mm
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-steel-200 shadow-card sm:col-span-2">
                <img
                  src="/images/factory-floor.jpg"
                  alt="Sheet metal fabrication workshop floor"
                  className="aspect-[16/9] w-full object-cover"
                />
              </div>
              <div className="overflow-hidden rounded-xl border border-steel-200 shadow-card">
                <img
                  src="/images/perforation.jpg"
                  alt="Sheet perforation punching operation"
                  className="aspect-[3/2] w-full object-cover"
                />
              </div>
              <div className="overflow-hidden rounded-xl border border-steel-200 shadow-card">
                <img
                  src="/images/finished-trays.jpg"
                  alt="Finished perforated cable trays stacked for dispatch"
                  className="aspect-[3/2] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Highlights */}
      <section className="border-y border-steel-200 bg-steel-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="section-eyebrow">Capabilities &amp; Scope</span>
            <h2 className="section-heading mt-2">Core Focus Areas</h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {ABOUT_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-xl border border-steel-200 bg-white p-6 shadow-card">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-accent-400">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-xl font-bold uppercase text-navy-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-steel-600">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase text-navy-900 sm:text-3xl">
              Explore Our Perforated Cable Tray Catalogue
            </h2>
            <p className="mt-1 text-sm text-steel-600 sm:text-base">
              View all height series, select 1.8 mm or 2 mm thickness, and generate your online quotation.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/products" className="btn-navy">
              <span>View Product Catalogue</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/calculator" className="btn-primary">
              <Calculator className="h-4 w-4" />
              <span>Calculate Price</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

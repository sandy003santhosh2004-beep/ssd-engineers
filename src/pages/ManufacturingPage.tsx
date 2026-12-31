import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, CheckCircle2 } from 'lucide-react';

interface ProcessStage {
  step: string;
  title: string;
  image: string;
  summary: string;
  points: string[];
}

const STAGES: ProcessStage[] = [
  {
    step: '01',
    title: 'Metal Sheet Preparation',
    image: '/images/sheet-preparation.jpg',
    summary:
      'Flat metal sheets of specified thickness (1.8 mm and 2 mm) are staged, checked for surface condition and thickness uniformity, and prepared for dimensional processing.',
    points: [
      'Selection of required 1.8 mm or 2 mm sheet gauge',
      'Surface and flatness verification prior to cutting',
      'Layout planning based on target tray width and side-rail height',
    ],
  },
  {
    step: '02',
    title: 'Sheet Metal Cutting',
    image: '/images/sheet-cutting.jpg',
    summary:
      'Prepared sheets are sheared to accurate blank widths corresponding to the unfolded geometry of the cable tray base, side rails, and return flanges.',
    points: [
      'Dimensional blanking for widths from 50 mm to 1000 mm',
      'Square edge shearing for consistent channel alignment',
      'Clean strip preparation ahead of perforation',
    ],
  },
  {
    step: '03',
    title: 'Perforation',
    image: '/images/perforation.jpg',
    summary:
      'Uniform rows of slotted perforations are punched along the sheet blank to provide ventilation, drainage, and cable fastening slots in the finished cable tray.',
    points: [
      'Consistent slot spacing across the tray base',
      'Ventilated pattern supporting heat dissipation along cable runs',
      'Mounting and cable-tie slot geometry',
    ],
  },
  {
    step: '04',
    title: 'Metal Bending',
    image: '/images/bending.jpg',
    summary:
      'Perforated blanks are formed along longitudinal bend lines to achieve the specified U-channel profile and side-rail height (50 mm, 75 mm, or 100 mm).',
    points: [
      'Accurate 90-degree channel forming',
      'Consistent side-rail heights across 50 mm, 75 mm, and 100 mm series',
      'Longitudinal stiffness across narrow and wide tray sections',
    ],
  },
  {
    step: '05',
    title: 'Cable Tray Fabrication',
    image: '/images/fabrication.jpg',
    summary:
      'Formed perforated channels undergo edge finishing and deburring so smooth interior surfaces protect cable insulation during pulling and installation.',
    points: [
      'Edge deburring to prevent cable jacket abrasion',
      'Straightness and end-profile finishing',
      'Batch organization by width, height, and thickness',
    ],
  },
  {
    step: '06',
    title: 'Product Inspection',
    image: '/images/inspection.jpg',
    summary:
      'Completed cable tray sections are checked for width, side-rail height, sheet thickness, perforation alignment, and edge finish before stacking for dispatch.',
    points: [
      'Verification of width, height, and sheet thickness',
      'Visual check of perforation uniformity and edge quality',
      'Organized stacking for customer orders and dispatch',
    ],
  },
];

export function ManufacturingPage() {
  return (
    <div>
      {/* Header */}
      <section className="relative overflow-hidden bg-navy-950 py-16 text-white sm:py-20">
        <img
          src="/images/factory-floor.jpg"
          alt="Primeline Trays manufacturing workshop"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/90 to-navy-950/70" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-400">
            Sheet-Metal Process
          </span>
          <h1 className="mt-2 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">
            OUR MANUFACTURING CAPABILITIES
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-steel-200 sm:text-lg">
            A structured six-stage sheet-metal fabrication workflow transforming flat steel sheets into perforated cable
            trays across multiple widths, heights, and thicknesses.
          </p>
        </div>
      </section>

      {/* Step-by-Step Visual Process */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:space-y-16 lg:px-8">
          {STAGES.map((stage, idx) => {
            const isReversed = idx % 2 === 1;
            return (
              <div
                key={stage.step}
                className="grid items-center gap-8 rounded-2xl border border-steel-200 bg-white p-6 shadow-card sm:p-8 lg:grid-cols-12"
              >
                <div className={`lg:col-span-6 ${isReversed ? 'lg:order-2' : ''}`}>
                  <div className="relative overflow-hidden rounded-xl border border-steel-200 bg-steel-100">
                    <img
                      src={stage.image}
                      alt={stage.title}
                      className="aspect-[3/2] w-full object-cover"
                    />
                    <span className="absolute left-4 top-4 rounded-md bg-navy-950/90 px-3 py-1 font-display text-base font-bold uppercase tracking-wider text-accent-400 ring-1 ring-accent-500/50">
                      Step {stage.step}
                    </span>
                  </div>
                </div>

                <div className={`lg:col-span-6 ${isReversed ? 'lg:order-1' : ''}`}>
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-600">
                    Stage {stage.step} of {STAGES.length}
                  </div>
                  <h2 className="mt-2 font-display text-3xl font-bold uppercase text-navy-900">{stage.title}</h2>
                  <p className="mt-3 text-base leading-relaxed text-steel-700">{stage.summary}</p>
                  <ul className="mt-5 space-y-2.5">
                    {stage.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-sm font-medium text-navy-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-500" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-steel-200 bg-steel-50 py-14">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase text-navy-900 sm:text-3xl">
              Ready to Specify Your Perforated Cable Trays?
            </h2>
            <p className="mt-1 text-sm text-steel-600 sm:text-base">
              Browse available configurations or calculate a weight-based price estimate online.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/products" className="btn-navy">
              <span>Explore Catalogue</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/calculator" className="btn-primary">
              <Calculator className="h-4 w-4" />
              <span>Price Calculator</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

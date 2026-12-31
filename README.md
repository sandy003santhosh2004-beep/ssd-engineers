# PRIMELINE TRAYS — Industrial Manufacturing Website & Online Quotation System

Official manufacturing website, dynamic product catalogue, weight-based online quotation & PDF generator, WhatsApp enquiry workflow, and Supabase-powered administrator dashboard for **Primeline Trays** (Perforated Cable Tray & Sheet-Metal Manufacturing).

---

## 1. Architecture & Technology Stack

- **Frontend:** React 19, Vite 8, TypeScript (strict), Tailwind CSS 3, React Router 7, Lucide React
- **PDF Generation:** `jspdf` + `jspdf-autotable` (vector A4 estimate with brand mark / uploaded logo, item table, totals, and commercial disclaimers)
- **Backend & Database:** Supabase (PostgreSQL, Row Level Security, `SECURITY DEFINER` RPCs, Supabase Auth, Supabase Storage)
- **Automated Verification:** Vitest (catalogue, pricing maths, IST formatting, WhatsApp links, PDF output) + PGlite PostgreSQL security test harness (`scripts/test-db.mjs`)

---

## 2. Supplied Catalogue & Pricing Specification

- **Main Category:** Perforated Cable Trays
- **Sheet Thicknesses:** `1.8 mm` and `2 mm`
- **Confirmed Height Categories:**
  - **50 mm Height:** `50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 600, 750, 900, 1000 mm` (14 widths × 2 thicknesses)
  - **75 mm Height:** `75, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 750, 900, 1000 mm` (14 widths × 2 thicknesses)
  - **100 mm Height:** `100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 750, 900, 1000 mm` (14 widths × 2 thicknesses)
  - *Extensible without code changes:* Adding new heights (e.g., `125 mm` or `150 mm`) in **Admin → Product Management → Add Height Category / Bulk Widths** automatically adds new height category cards and tabs across the public catalogue and calculator.
- **Initial Availability:** `50 × 50 mm (1.8 mm)` = **Limited Stock**; all other configurations = **Made to Order**.
- **Initial Material Rate:** `₹120.00/kg` (revised `15 December 2026, 05:30 PM` in `Asia/Kolkata`), paired with the commercial disclaimer:
  - *"Prices are per running meter, excluding GST. Final quote is confirmed on call."*
  - Weight-based subtotal calculation: `Estimated subtotal = Weight in kg × Rate per kg`.

---

## 3. Supabase Setup Instructions (Required for Live Database & Admin Login)

When `.env.local` is not yet configured, the application clearly displays a **Supabase Not Connected** banner, renders the initial seeded specification in read-only mode, and disables fake database writes or fake admin logins. Follow these 4 steps to connect your live Supabase project:

### Step 1 — Create a Supabase Project & Configure `.env.local`

1. Create a new project at https://supabase.com/dashboard.
2. Go to **Project Settings → API** and copy your **Project URL** and **`anon` public** key.
3. Copy `.env.example` to `.env.local` in the project root:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

> **Security:** Never place your `service_role` key inside `.env.local` or any `VITE_` variable. Everything prefixed with `VITE_` is shipped to the browser.

### Step 2 — Run Database Migrations & Seed Data

Open **Supabase Dashboard → SQL Editor** and execute these files in order:

1. `supabase/migrations/20261231000100_initial_schema.sql` — Creates all 8 tables (`admin_profiles`, `products`, `pricing_settings`, `pricing_history`, `quotations`, `quotation_items`, `enquiries`, `company_settings`), foreign keys, check constraints, indexes, triggers, server-side RPCs (`create_quotation`, `admin_update_rate`, `is_admin`), column-level grants, and Row Level Security (RLS) policies.
2. `supabase/migrations/20261231000200_storage.sql` — Creates the public-read, admin-write `branding` Storage bucket (PNG/JPG/WebP up to 2 MB) for company logo uploads.
3. `supabase/seed.sql` — Idempotently seeds all perforated cable tray configurations, the initial `₹120.00/kg` (`15 Dec 2026, 05:30 PM IST`) material rate + history entry, and initial company contact settings (`+91 90000 00000`).

### Step 3 — Provision the Administrator Account

Public admin registration is intentionally disabled. To grant administrator access:

1. Go to **Supabase Dashboard → Authentication → Users → Add user → Create new user**.
2. Enter the owner's email and a strong password, and check **Auto Confirm User**.
3. Open `supabase/admin_bootstrap.sql`, replace `owner@example.com` with that email address, and run it in the **SQL Editor** to add an active row in `public.admin_profiles`.
4. Sign in at `/admin/login`.

### Step 4 — Update Official Phone, WhatsApp, Email, Address & Logo

Once signed in at `/admin`, open **Company Settings** (`/admin/settings`) to replace the placeholder `+91 90000 00000` phone and WhatsApp numbers with your official numbers, set your email and factory address, and upload your company logo.

---

## 4. Running Locally, Building & Testing

If Node.js is installed globally on your machine:

```bash
npm install
npm run dev          # Start dev server at http://localhost:5173
npm run typecheck    # Strict TypeScript check
npm run test         # Vitest unit & PDF generation suite
npm run test:db      # 68 PostgreSQL schema, RLS & RPC security tests (via PGlite)
npm run build        # Production build into dist/
npm run preview      # Preview production bundle
```

On Windows machines without a global Node.js installation, a portable Node LTS binary is bundled under `.tools/node-v26.15.1-win-x64` — simply run **`start-dev.bat`** to start and open the site in your browser.

---

## 5. Security Model Summary

- **Row Level Security (RLS)** is enabled on all 8 public tables and `storage.objects`.
- **Server-Side Quotation Maths:** Public visitors cannot insert directly into `quotations` or `quotation_items`. Quotations are created exclusively through `public.create_quotation(...)`, which looks up the trusted `pricing_settings.rate_per_kg` and active `products` rows on the server, ignores any client-supplied price fields, records an immutable rate snapshot, and generates a sequential `PLT-YYYYMMDD-NNNNN` quotation number.
- **Immutable Quotation Totals:** Even authenticated administrators are only granted `UPDATE (status, admin_notes)` on `public.quotations` — stored quotation monetary totals cannot be tampered with.
- **Atomic Rate Auditing:** Direct writes to `pricing_settings` are revoked; rate updates run through `public.admin_update_rate(...)`, which verifies `public.is_admin()` and writes to `pricing_history` in the same transaction.
- **Role-Verified Admin Access:** Signing into Supabase Auth alone grants zero admin rights; every RLS policy, admin RPC, and frontend `<RequireAdmin>` guard checks `public.admin_profiles` (`is_active = true`).

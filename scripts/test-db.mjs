/**
 * Database & RLS integration tests for SSD Engineers product-wise pricing.
 *
 * Applies all migrations (initial_schema, storage, product_wise_pricing) + seed
 * inside PGlite (embedded PostgreSQL) and verifies all 11 product-wise pricing
 * & security test cases under anon, non-admin authenticated, and admin roles.
 *
 * Usage: npm run test:db
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  \u2714 ${name}`);
  } else {
    failed++;
    console.log(`  \u2718 ${name} ${detail}`);
  }
}

const db = new PGlite();

async function as(role, sub = '') {
  await db.exec(`reset role;`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [sub]);
  if (role !== 'postgres') await db.exec(`set role ${role};`);
}

async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}

async function expectError(name, fn, pattern) {
  try {
    await fn();
    check(name, false, '(expected an error, got success)');
  } catch (e) {
    const ok = pattern ? pattern.test(e.message) : true;
    check(name, ok, ok ? '' : `(unexpected error: ${e.message})`);
  }
}

// Supabase platform stubs
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;

  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false,
                                file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(),
                                bucket_id text references storage.buckets(id), name text, owner uuid);
  alter table storage.objects enable row level security;
`);

console.log('\nApplying all migrations + seed');
await db.exec(read('supabase/migrations/20261231000100_initial_schema.sql'));
await db.exec(read('supabase/migrations/20261231000200_storage.sql'));
await db.exec(read('supabase/seed.sql'));
await db.exec(read('supabase/migrations/20270101000100_product_wise_pricing.sql'));
await db.exec(read('supabase/migrations/20270101000200_product_management_upgrade.sql'));
await db.exec(read('supabase/migrations/20270101000300_perforated_cable_trays_only.sql'));
await db.exec(read('supabase/migrations/20270101000400_security_hardening.sql'));
check('all migrations including security_hardening applied cleanly without data loss', true);

await db.exec(`
  insert into auth.users (id, email) values
    ('${ADMIN_ID}', 'santhoshkumarnd5@gmail.com'),
    ('${USER_ID}', 'customer@example.com');
  insert into public.admin_profiles (user_id, full_name, email, role)
    values ('${ADMIN_ID}', 'SSD Engineers Admin', 'santhoshkumarnd5@gmail.com', 'super_admin');
`);

// Select 3 existing products (two with same material MS, one unpriced)
const allProducts = await rows(`select * from public.products order by height_mm, thickness_mm, width_mm`);
check('existing 84 products preserved', allProducts.length === 84, `got ${allProducts.length}`);

const prodA = allProducts[0]; // 50 x 50 x 1.8
const prodB = allProducts[1]; // 75 x 50 x 1.8
const prodUnpriced = allProducts[2]; // 100 x 50 x 1.8

await db.query(`update public.products set material = 'MS' where id in ($1, $2, $3)`, [
  prodA.id,
  prodB.id,
  prodUnpriced.id,
]);

console.log('\nTest 11: Unpriced products rejected without substituting any default/other price');
await as('anon');
check(
  'no default product_prices exist initially',
  (await rows(`select id, product_id, price_per_kg, updated_at from public.product_prices`)).length === 0,
);
await expectError(
  'anon cannot read admin-only updated_by_email column on product_prices',
  () => rows(`select updated_by_email from public.product_prices`),
  /permission denied/,
);
await expectError(
  'create_quotation rejects unpriced product with contact message',
  () =>
    rows(`select public.create_quotation('Ravi Kumar', '+91 98765 43210', $1::jsonb)`, [
      JSON.stringify([{ product_id: prodUnpriced.id, weight_kg: 10 }]),
    ]),
  /Price not available/,
);

console.log('\nTest 10: Non-admin & anon cannot modify product prices or view history');
await expectError(
  'anon cannot call admin_set_product_price',
  () => rows(`select public.admin_set_product_price($1, 120)`, [prodA.id]),
  /permission denied|Not authorised/,
);
await expectError(
  'anon cannot insert into product_prices',
  () => rows(`insert into public.product_prices (product_id, price_per_kg) values ($1, 120)`, [prodA.id]),
  /permission denied/,
);
await expectError(
  'anon cannot read product_price_history',
  () => rows(`select * from public.product_price_history`),
  /permission denied/,
);

await as('authenticated', USER_ID);
await expectError(
  'non-admin authenticated user cannot call admin_set_product_price',
  () => rows(`select public.admin_set_product_price($1, 120)`, [prodA.id]),
  /Not authorised/,
);
check(
  'non-admin authenticated user sees 0 rows in product_price_history',
  (await rows(`select * from public.product_price_history`)).length === 0,
);

console.log('\nTests 1–4: Admin enters independent prices for two same-material products & edits only first');
await as('authenticated', ADMIN_ID);
await rows(`select public.admin_set_product_price($1, 120)`, [prodA.id]);
await rows(`select public.admin_set_product_price($1, 125)`, [prodB.id]);

let pA = (await rows(`select price_per_kg from public.product_prices where product_id = $1`, [prodA.id]))[0];
let pB = (await rows(`select price_per_kg from public.product_prices where product_id = $1`, [prodB.id]))[0];
check('Product A has ₹120/kg and Product B has ₹125/kg independently', Number(pA.price_per_kg) === 120 && Number(pB.price_per_kg) === 125);

// Change ONLY Product A to 132.50
await rows(`select public.admin_set_product_price($1, 132.5)`, [prodA.id]);
pA = (await rows(`select price_per_kg from public.product_prices where product_id = $1`, [prodA.id]))[0];
pB = (await rows(`select price_per_kg from public.product_prices where product_id = $1`, [prodB.id]))[0];
check('Product A updated to ₹132.50/kg', Number(pA.price_per_kg) === 132.5);
check('Product B remains unchanged at ₹125.00/kg', Number(pB.price_per_kg) === 125);
check(
  'Product Unpriced still has no price record',
  (await rows(`select * from public.product_prices where product_id = $1`, [prodUnpriced.id])).length === 0,
);

const histA = await rows(
  `select previous_price, new_price, changed_by, changed_by_email from public.product_price_history where product_id = $1 order by changed_at asc`,
  [prodA.id],
);
check(
  'Product A history records initial (null -> 120) and edit (120 -> 132.50) with admin ID',
  histA.length === 2 &&
    histA[0].previous_price === null &&
    Number(histA[0].new_price) === 120 &&
    Number(histA[1].previous_price) === 120 &&
    Number(histA[1].new_price) === 132.5 &&
    histA[1].changed_by === ADMIN_ID,
);

console.log('\nTests 5–7: Multi-product quotation uses each product’s own price');
await as('anon');
const q1 = (
  await rows(`select public.create_quotation($1, $2, $3::jsonb, $4, $5, $6) as q`, [
    'Ravi Kumar',
    '+91 98765 43210',
    JSON.stringify([
      { product_id: prodA.id, weight_kg: 10, rate_per_kg: 1, subtotal: 1 }, // client price must be ignored
      { product_id: prodB.id, weight_kg: 20, rate_per_kg: 1, subtotal: 1 },
    ]),
    'ravi@example.com',
    'Kumar Electricals',
    null,
  ])
)[0].q;

check('Quotation line 1: Product A 10 kg × ₹132.50 = ₹1,325.00', Number(q1.items[0].rate_per_kg) === 132.5 && Number(q1.items[0].subtotal) === 1325);
check('Quotation line 2: Product B 20 kg × ₹125.00 = ₹2,500.00', Number(q1.items[1].rate_per_kg) === 125 && Number(q1.items[1].subtotal) === 2500);
check('Quotation material snapshot preserved', q1.items[0].material === 'MS' && q1.items[1].material === 'MS');
check('Total weight = 30 kg & Grand total = ₹3,825.00', Number(q1.total_weight_kg) === 30 && Number(q1.grand_total) === 3825);

console.log('\nTests 8–9: Changing product price does not alter old quotations, new quotations use latest price');
await as('authenticated', ADMIN_ID);
await rows(`select public.admin_set_product_price($1, 160)`, [prodA.id]);

const oldItems = await rows(
  `select line_no, rate_per_kg, subtotal from public.quotation_items where quotation_id = $1 order by line_no`,
  [q1.id],
);
const oldHeader = (await rows(`select grand_total from public.quotations where id = $1`, [q1.id]))[0];
check(
  'Old quotation preserves original Product A price snapshot (₹132.50) and grand total (₹3,825.00)',
  Number(oldItems[0].rate_per_kg) === 132.5 &&
    Number(oldItems[0].subtotal) === 1325 &&
    Number(oldHeader.grand_total) === 3825,
);

await as('anon');
const q2 = (
  await rows(`select public.create_quotation('Anita Shah', '+91 98765 43211', $1::jsonb) as q`, [
    JSON.stringify([{ product_id: prodA.id, weight_kg: 10 }]),
  ])
)[0].q;
check('New quotation uses updated Product A price: 10 kg × ₹160 = ₹1,600.00', Number(q2.grand_total) === 1600);

console.log('\nProduct Management Upgrade: SKU, Barcode, Matrix Batch, Stock & History');
await as('authenticated', ADMIN_ID);
check('existing product auto-backfilled SKU SSD-PCT-050-018-050', prodA.sku === 'SSD-PCT-050-018-050', prodA.sku);
check('existing product barcode matches SKU', prodA.barcode === prodA.sku, prodA.barcode);

await expectError(
  'SKU is permanent after product creation (cannot be changed on UPDATE)',
  () => rows(`update public.products set sku = 'SSD-PCT-999-999-999' where id = $1`, [prodA.id]),
  /permanent/,
);

const batchRes = (
  await rows(`select public.admin_create_products_batch($1::jsonb) as r`, [
    JSON.stringify([
      {
        category: 'Perforated Cable Tray',
        product_type: 'Perforated Cable Tray',
        material: 'GI',
        finish: 'Hot-Dip Galvanized',
        length_mm: 2500,
        height_mm: 125,
        width_mm: 300,
        thickness_mm: 2,
        price_per_kg: 155,
        opening_stock: 40,
        current_stock: 40,
        minimum_stock: 10,
        stock_unit: 'pcs',
      },
      {
        // Unrelated category must be rejected
        category: 'Cable Raceway',
        height_mm: 50,
        width_mm: 100,
        thickness_mm: 1.8,
      },
      {
        // Duplicate of existing prodA configuration -> must fail without aborting valid row 1
        category: 'Perforated Cable Tray',
        material: 'MS',
        height_mm: 50,
        width_mm: 50,
        thickness_mm: 1.8,
      },
    ]),
  ])
)[0].r;

check(
  'Matrix/Batch created 1 valid Perforated Cable Tray and rejected 1 unrelated category + 1 duplicate',
  batchRes.created_count === 1 && batchRes.failed_count === 2,
  JSON.stringify(batchRes),
);
check('Auto-generated SKU for Perforated Cable Tray = SSD-PCT-125-020-300', batchRes.created[0].sku === 'SSD-PCT-125-020-300', batchRes.created[0]?.sku);

await expectError(
  'Direct insert of unrelated category is blocked by DB trigger',
  () => rows(`insert into public.products (category, width_mm, height_mm, thickness_mm) values ('Ladder Cable Tray', 200, 100, 2)`),
  /Perforated Cable Tray/,
);
const activeCats = await rows(`select name from public.product_categories where is_active = true`);
check('Only Perforated Cable Tray category is active', activeCats.length === 1 && activeCats[0].name === 'Perforated Cable Tray');

const newProdId = batchRes.created[0].id;
const newProdPrice = (await rows(`select price_per_kg from public.product_prices where product_id = $1`, [newProdId]))[0];
check('Matrix/Batch saved individual price ₹155/kg', Number(newProdPrice.price_per_kg) === 155);

await rows(`select public.admin_update_product_stock($1, 8, 10, 'pcs', 'Dispatched 32 pcs')`, [newProdId]);
const stkHist = await rows(`select previous_stock, new_stock, change_qty, reason from public.product_stock_history where product_id = $1 order by changed_at asc`, [newProdId]);
check(
  'Stock history logs Opening stock (0 -> 40) and update (40 -> 8, delta -32)',
  stkHist.length === 2 && Number(stkHist[0].new_stock) === 40 && Number(stkHist[1].new_stock) === 8 && Number(stkHist[1].change_qty) === -32,
);

await as('authenticated', USER_ID);
await expectError(
  'non-admin cannot run admin_create_products_batch',
  () => rows(`select public.admin_create_products_batch('[{"height_mm":50,"width_mm":120,"thickness_mm":2}]'::jsonb)`),
  /Not authorised/,
);
await expectError(
  'non-admin cannot run admin_update_product_stock',
  () => rows(`select public.admin_update_product_stock($1, 99)`, [newProdId]),
  /Not authorised/,
);
check('non-admin sees 0 rows in product_stock_history', (await rows(`select * from public.product_stock_history`)).length === 0);

console.log('\nSecurity Hardening Tests: Audit Logs, Rate Limiting, XSS Guards, Legacy Lockout');
check('non-admin sees 0 rows in admin_audit_logs', (await rows(`select * from public.admin_audit_logs`)).length === 0);
const delRes = await db.query(`delete from public.products where id = $1`, [prodA.id]);
check('non-admin cannot delete products (0 rows affected by RLS)', delRes.affectedRows === 0);
check('non-admin cannot read private customer quotations (0 rows)', (await rows(`select * from public.quotations`)).length === 0);
check('non-admin cannot read private customer enquiries (0 rows)', (await rows(`select * from public.enquiries`)).length === 0);

await as('anon');
await expectError(
  'anon cannot read legacy pricing_settings table',
  () => rows(`select * from public.pricing_settings`),
  /permission denied/,
);
await expectError(
  'anon cannot read admin_audit_logs',
  () => rows(`select * from public.admin_audit_logs`),
  /permission denied/,
);
await expectError(
  'DB rejects XSS script-tag payload in public enquiry',
  () => rows(`insert into public.enquiries (customer_name, mobile, message) values ('<script>alert(1)</script>', '+91 98765 00001', 'hi')`),
  /Invalid characters/,
);
await expectError(
  'DB rejects XSS script-tag payload in create_quotation',
  () => rows(`select public.create_quotation('<script>x</script>', '+91 98765 00002', $1::jsonb)`, [JSON.stringify([{ product_id: prodA.id, weight_kg: 5 }])]),
  /Invalid characters/,
);
for (let i = 0; i < 5; i++) {
  await rows(`insert into public.enquiries (customer_name, mobile, message) values ('Rate Test', '+91 98765 99999', 'test')`);
}
await expectError(
  'DB rate-limits 6th enquiry from same mobile within 15 minutes',
  () => rows(`insert into public.enquiries (customer_name, mobile, message) values ('Rate Test', '+91 98765 99999', 'spam')`),
  /Too many enquiries/,
);

await as('authenticated', ADMIN_ID);
const auditRows = await rows(`select action, entity_type from public.admin_audit_logs`);
check('Admin audit log recorded admin product/price/stock operations', auditRows.length >= 3, `got ${auditRows.length}`);
await expectError(
  'Admin cannot delete immutable audit log records',
  () => rows(`delete from public.admin_audit_logs`),
  /permission denied/,
);

console.log(`\n${passed} passed, ${failed} failed\n`);
await db.close();
process.exit(failed ? 1 : 0);

// No external connection. Only the Supabase-specific interfaces are simulated.
// PostgreSQL executes the same catalog schema, RPCs, grants and RLS policies as the site.
const { before, after, beforeEach, afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const db = new PGlite();
const image = 'edits/00000000-0000-4000-8000-000000000001/' + 'a'.repeat(64) + '.png';
const admin = { app_metadata: { wuwish_admin: true } };
const seven = Array.from({ length: 7 }, (_, i) => ({ key: 'banner-' + (7 - i) }));

before(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema storage;
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true),'')::jsonb
    $$;
    create table storage.objects (bucket_id text, name text, metadata jsonb);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to anon, authenticated;
    grant select on storage.objects to anon, authenticated;
    grant insert on storage.objects to authenticated;
  `);
  for (const file of [
    '202612250002_wuwish_catalog.sql',
    '202612250004_storefront.sql',
    '202612280001_banner_reorder.sql',
    '202612290001_admin_product_stats.sql'
  ]) {
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations', file), 'utf8'));
  }
  await db.exec(`
    insert into public.banners (legacy_id,sort_order,storage_path,mime_type,size_bytes,sha256)
      select 'banner-'||n,n,'banner/'||n||'.png','image/png',10,repeat('b',64)
      from generate_series(1,7) n;
    insert into storage.objects
      select 'wuwish-rent-import', storage_path, '{}' from public.banners;
    insert into storage.objects values ('wuwish-rent-import','unpublished.png','{}'),
      ('other-bucket','banner/1.png','{}');
  `);
});
after(() => db.close());
beforeEach(() => db.exec('begin'));
afterEach(() => db.exec('rollback'));

async function login(claims) {
  await db.exec(claims ? 'set local role authenticated' : 'set local role anon');
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(claims ?? {})]);
}

async function write(action, payload) {
  const result = await db.query('select public.catalog_write($1,$2) as result', [
    action,
    JSON.stringify(payload)
  ]);
  return result.rows[0].result;
}

async function search(filter = {}) {
  const result = await db.query('select public.catalog_search($1) as result', [
    JSON.stringify(filter)
  ]);
  return result.rows[0].result;
}

async function stageImage(file = image) {
  await db.query(
    `insert into storage.objects values
    ('wuwish-rent-import',$1,'{"mimetype":"image/png","size":100}')`,
    [file]
  );
}

test('anonymous reads see only published media in the catalog bucket', async () => {
  await login();
  const { rows } = await db.query('select name from storage.objects order by name');
  assert.deepEqual(
    rows.map((row) => row.name),
    seven.map((slot) => 'banner/' + slot.key.slice(-1) + '.png').reverse()
  );
  assert.deepEqual(await search(), { total_count: 0, results: [] });
  await assert.rejects(db.query('select * from public.products'), { code: '42501' });
});

test('anonymous clients cannot call the publishing function', async () => {
  await login();
  await assert.rejects(write('banners', seven), { code: '42501' });
});

test('a profile field cannot grant administrator access', async () => {
  await login({ user_metadata: { wuwish_admin: true } });
  await assert.rejects(write('banners', seven), { code: '42501' });
});

test('ordinary accounts cannot stage files through Storage RLS', async () => {
  await login({});
  await assert.rejects(stageImage(), { code: '42501' });
});

test('admin product lifecycle updates public search, category links and media visibility', async () => {
  await login(admin);
  await stageImage();
  const visible = async () =>
    (await db.query('select name from storage.objects where name=$1', [image])).rows.length;
  assert.equal(await visible(), 0);
  const info = {
    name: '測試服裝',
    title: '測試劇名',
    number: '0012',
    category: 'disney,halloween'
  };
  const { image_id } = await write('create', { info, path: image });
  assert.match(image_id, /^[a-f0-9]{32}$/);
  assert.equal(await visible(), 1);
  assert.equal((await search({ category: 'halloween' })).total_count, 1);
  await write('update', { image_id, info: { category: 'cartoonsanimations' } });
  await login();
  assert.equal((await search({ category: 'halloween' })).total_count, 0);
  const result = await search({ category: 'cartoonsanimations' });
  assert.equal(result.results[0].info.number, '0012');
  assert.equal(result.results[0].image_path, image);
  await db.exec('reset role');
  const links = await db.query('select category_slug,position from public.product_categories');
  assert.deepEqual(links.rows, [{ category_slug: 'cartoonsanimations', position: 1 }]);
  await login(admin);
  await write('delete', { image_ids: [image_id] });
  await login();
  assert.equal((await search()).total_count, 0);
  assert.equal(await visible(), 0);
});

test('legacy product edits preserve metadata across text-only and image-only saves', async () => {
  await login(admin);
  await stageImage();
  const info = { name: '原名稱', title: '', number: '0012', category: 'disney,disney' };
  const { image_id } = await write('create', { info, path: image });
  await write('update', { image_id, info: { name: '新名稱' } });
  const edited = (await search()).results[0];
  assert.equal(edited.image_path, image);
  assert.equal(edited.info.name, '新名稱');
  assert.equal(edited.info.number, '0012');
  assert.equal(edited.info.category, info.category);
  const replacement = image.replace('a'.repeat(64), 'b'.repeat(64));
  await stageImage(replacement);
  await write('update', { image_id, info: {}, path: replacement });
  await login();
  const updated = (await search()).results[0];
  assert.equal(updated.image_id, image_id);
  assert.equal(updated.image_path, replacement);
  assert.deepEqual(updated.info, edited.info);
});

test('invalid banner replacement rolls back all seven positions', async () => {
  await login(admin);
  await write('banners', seven);
  await db.exec('savepoint valid_order');
  const invalid = [...seven].reverse();
  invalid[5] = { ...invalid[5], path: image };
  await assert.rejects(write('banners', invalid), { code: 'P0002' });
  await db.exec('rollback to valid_order');
  await login();
  const { rows } = await db.query('select public.catalog_banners() as banners');
  assert.deepEqual(
    rows[0].banners.map((row) => row.key),
    seven.map((slot) => slot.key)
  );
});

test('admin banner publish scopes the shift and replaces one image', async () => {
  const { rows } = await db.query(
    "select pg_get_functiondef('public.catalog_write(text,jsonb)'::regprocedure) as src"
  );
  // PGlite has no Supabase safe-update guard. Check the statement as well as its effects.
  assert.match(rows[0].src, /set sort_order=b\.sort_order\+7\s+where b\.legacy_id in/i);
  await login(admin);
  await stageImage();
  const slots = seven.map((slot, i) => (i === 2 ? { ...slot, path: image } : slot));
  const saved = await write('banners', slots);
  assert.deepEqual(
    saved.map((row) => [row.key, row.order]),
    seven.map((slot, i) => [slot.key, i + 1])
  );
  assert.equal(saved[2].image_path, image);
  assert.equal(saved[0].image_path, 'banner/7.png');
});

test('a stale bulk delete leaves every selected product available', async () => {
  await login(admin);
  await stageImage();
  const info = { name: '驗收', category: 'disney' };
  const { image_id } = await write('create', { info, path: image });
  await db.exec('savepoint before_delete');
  await assert.rejects(write('delete', { image_ids: [image_id, 'missing'] }), /stale selection/);
  await db.exec('rollback to before_delete');
  await login();
  assert.equal((await search()).results[0].image_id, image_id);
});

const stats = async () =>
  (await db.query('select public.admin_product_stats() as stats')).rows[0].stats;

for (const [role, claims] of [
  ['anonymous', null],
  ['ordinary', { user_metadata: { wuwish_admin: true } }],
  ['non-boolean role', { app_metadata: { wuwish_admin: 'true' } }]
]) {
  test('product counts reject ' + role, async () => {
    await login(claims);
    await assert.rejects(stats(), { code: '42501' });
  });
}

test('product counts deduplicate category links and follow create, edit and removal', async () => {
  await login(admin);
  const empty = { total: 0, multiple: 0, categories: {} };
  assert.deepEqual(await stats(), empty);
  await stageImage();
  const { image_id } = await write('create', {
    info: { name: '跨類', category: 'men-traditional-chinese,halloween,halloween' },
    path: image
  });
  assert.deepEqual(await stats(), {
    total: 1,
    multiple: 1,
    categories: { 'men-traditional-chinese': 1, halloween: 1 }
  });
  await write('update', { image_id, info: { category: 'women-traditional-chinese' } });
  assert.deepEqual(await stats(), {
    total: 1,
    multiple: 0,
    categories: { 'women-traditional-chinese': 1 }
  });
  await write('delete', { image_ids: [image_id] });
  assert.deepEqual(await stats(), empty);
});

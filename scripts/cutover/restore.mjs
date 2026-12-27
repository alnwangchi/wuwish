// Recovery drill for the December 2026 WuWish catalog snapshot.
// Offline only. Never connects to Postgres, Storage or DNS providers.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { createDecipheriv, createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

process.umask(0o077);
const dir = '.cutover-private';
const key = Buffer.from(fs.readFileSync('.env.wuwish-recovery.local', 'utf8').trim(), 'hex');
assert.equal(key.length, 32);
function open(name) {
  assert(/^[\w-]+$|^objects\/[0-9a-f]{64}$/.test(name));
  const data = fs.readFileSync(path.join(dir, name + '.enc'));
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(-16));
  cipher.setAAD(Buffer.from(name));
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]);
}
const json = (name) => JSON.parse(open(name));
const sha = (data) => createHash('sha256').update(data).digest('hex');
const ddl = json('schema-v1');
assert.equal(
  sha(JSON.stringify(ddl)),
  'aebee037b15692a7d3bf239d76fc4b6aef7b1bc281795180d5010aacf1d44e59'
);
const schema = (name) => ddl['supabase/migrations/' + name + '.sql'];
const check = (name) => ddl['supabase/checks/' + name + '.sql'];
const source = json('pre-aws'),
  current = json('pre-supabase');
const original = json('pre-banner-0'),
  published = json('pre-banner-1');
const images = json('pre-supabase-files'),
  assets = json('site-assets');
const legacy = json('legacy-all');
const media = [],
  snapshot = [];
const approved = new Set(check('normalize_cartoon_products').match(/[a-f0-9]{32}/g));
assert.equal(approved.size, 5);
assert.equal(current.length, 4485);
assert.equal(source.length, current.length);
assert.equal(Object.keys(images).length, current.length);
assert.equal(Object.keys(legacy).length, current.length);
assert.equal(original.length, 7);
assert.equal(published.length, 7);
assert.equal(assets.length, 36);
function add(kind, row, metadata) {
  const ext = row.path.split('.').pop();
  const mime_type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[
    ext
  ];
  assert(mime_type);
  assert.equal(row.path, [kind, row.id, row.sha256 + '.' + ext].join('/'));
  snapshot.push({
    source_id: row.id,
    kind,
    source_order: row.order,
    metadata,
    object_path: row.path,
    sha256: row.sha256,
    size_bytes: row.bytes,
    mime_type
  });
  media.push({ file: 'wuwish-rent-import/' + row.path, sha256: row.sha256, bytes: row.bytes });
}
for (const [idx, row] of current.entries()) {
  const prev = source[idx];
  assert.equal(prev.id, row.id);
  assert.equal(prev.order, idx + 1);
  assert.equal(row.order, idx + 1);
  const info = { ...prev.info };
  if (approved.delete(row.id)) {
    assert.equal(info.category, '卡通/動漫');
    info.category = 'cartoonsanimations';
  }
  assert.deepEqual(info, row.info);
  const img = images[row.id];
  assert.equal(img.id, row.id);
  assert.deepEqual(legacy[row.id], img);
  add('rent', { ...row, ...img }, { image_id: row.id, image_path: prev.path, info: prev.info });
}
assert.equal(approved.size, 0);
for (const [i, row] of published.entries()) {
  const { order, imageAlt, createdAt, uploadTime, ...prev } = original[i];
  assert.equal(order, i + 1);
  assert.equal(order, row.order);
  assert.equal(imageAlt, row.imageAlt);
  for (const key of ['id', 'sha256', 'bytes']) assert.equal(prev[key], row[key]);
  add('banner', row, { order, imageAlt, createdAt, uploadTime });
}
for (const { id, bytes, sha256 } of assets) {
  assert(/^[a-z0-9_-]+\.[a-z0-9]+$/i.test(id));
  media.push({ file: 'wuwish-site/' + id, sha256, bytes });
}
assert.equal(new Set(media.map((x) => x.file)).size, 4528);
const infra = { host: json('aws-host'), alb: json('alb-0') };
const zone = json('route53');
assert.deepEqual(json('dns-check'), zone);
assert.equal(zone.records.length, 9);
const rollback = zone.records.filter(
  (r) => r.Type === 'A' && ['www.wuwish.com.tw.', 'wuwish.com.tw.'].includes(r.Name)
);
assert.equal(rollback.length, 2);
assert(rollback.every((r) => r.AliasTarget?.DNSName));
const copy = structuredClone(zone.records);
for (const item of rollback) {
  const index = copy.findIndex((x) => x.Name === item.Name && x.Type === 'A');
  copy[index] = { Name: item.Name, Type: 'A', TTL: 60, ResourceRecords: [{ Value: '192.0.2.1' }] };
}
assert.notDeepEqual(copy, zone.records);
for (const item of rollback)
  copy[copy.findIndex((x) => x.Name === item.Name && x.Type === 'A')] = item;
assert.deepEqual(copy, zone.records);
console.log('DNS offline rehearsal: 2 web aliases restored, all 9 records match');

const keep = process.argv.includes('--keep');
const target = fs.mkdtempSync(path.join(dir, 'restore-'));
let db,
  succeeded = false;
try {
  let bytes = 0;
  for (const row of media) {
    const b = open('objects/' + row.sha256);
    assert.equal(sha(b), row.sha256);
    assert.equal(b.length, row.bytes);
    const dest = path.join(target, row.file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, b, { flag: 'wx' });
    assert.equal(sha(fs.readFileSync(dest)), row.sha256);
    bytes += b.length;
  }
  console.log('Restored and read back', media.length, 'media files,', bytes, 'bytes');
  db = new PGlite();
  await db.exec(
    'create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;' +
      "create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;" +
      'create table storage.buckets (id text primary key, name text, public boolean);' +
      'create table storage.objects (bucket_id text, name text, metadata jsonb); alter table storage.objects enable row level security;' +
      'grant usage on schema auth,storage to anon,authenticated; grant select on storage.objects to anon,authenticated;'
  );
  for (const name of [
    '202612250001_wuwish_rent_import',
    '202612250002_wuwish_catalog',
    '202612250005_site'
  ])
    await db.exec(schema(name));
  await db.query(
    'insert into public.wuwish_rent_import select * from jsonb_populate_recordset(null::public.wuwish_rent_import,$1::jsonb)',
    [JSON.stringify(snapshot)]
  );
  await db.exec(
    "insert into storage.objects select 'wuwish-rent-import',object_path,jsonb_build_object('size',size_bytes,'mimetype',mime_type) from public.wuwish_rent_import"
  );
  await db.exec(check('promote_rent'));
  await db.exec(check('seal_rent'));
  await db.exec(schema('202612250004_storefront'));
  await db.exec(check('normalize_cartoon_products'));
  await db.exec(schema('202612280001_banner_reorder'));
  const result = await db.query(
    'select legacy_image_id as id, source_order as "order",legacy_info as info,storage_path as path from public.products order by source_order'
  );
  assert.deepEqual(result.rows, current);
  assert.equal(
    (await db.query('select count(*)::int as n from public.product_categories')).rows[0].n,
    5752
  );
  await db.exec('set role anon');
  const visible = await db.query('select public.catalog_banners() as banners');
  assert.deepEqual(
    visible.rows[0].banners,
    published.map((r) => ({ key: r.id, order: r.order, imageAlt: r.imageAlt, image_path: r.path }))
  );
  const cartoons = await db.query('select public.catalog_search($1::jsonb) as data', [
    JSON.stringify({ category: 'cartoonsanimations' })
  ]);
  assert.equal(cartoons.rows[0].data.total_count, 1023);
  await db.exec('reset role');
  console.log('Isolated PostgreSQL: 4485 products, 5752 links, 1023 cartoons, 7 banners');
  if (keep) {
    fs.writeFileSync(path.join(target, 'infrastructure.json'), JSON.stringify(infra), {
      flag: 'wx'
    });
    fs.writeFileSync(
      path.join(target, 'catalog.json'),
      JSON.stringify({ source, current, original, published, images, assets }),
      { flag: 'wx' }
    );
    const dump = await db.dumpDataDir('gzip');
    fs.writeFileSync(path.join(target, 'pglite.tar.gz'), Buffer.from(await dump.arrayBuffer()), {
      flag: 'wx'
    });
    fs.writeFileSync(path.join(target, 'route53.json'), JSON.stringify(zone), { flag: 'wx' });
    console.log('Private unencrypted recovery copy retained at', target);
  }
  succeeded = true;
} finally {
  await db?.close();
  if (!keep || !succeeded) fs.rmSync(target, { force: true, recursive: true });
}

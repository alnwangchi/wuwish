// Read-only cross-check before the domain cutover. No cookies, credentials or
// signed image URLs are written to the console or to disk.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

const source = 'https://www.wuwish.com.tw:9527';
const target = 'https://wuwish-kttm-git-upgrade-stack-v1-alnwangchis-projects.vercel.app';
const bucket =
  'https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/sign/wuwish-rent-import/';
const corrections = new Set([
  'c2ca541f3b8f4eb9aafd61e88de4f231',
  '62d809521a3c4253b1d8004c8b3e562f',
  '9a3c00524cbb422cac57a3d7a1e7f7d7',
  '0d1b9711c74a49e7bd28803a566a3b46',
  'ec979a5e47b4463186e7c42f0496ed2e'
]);
const full = process.argv.includes('--full');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const expected = process.env.WUWISH_EXPECTED_REVISION;
const firebase = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
async function get(url, headers = {}) {
  let status;
  for (let n = 0; n < 3; n++) {
    try {
      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(35000),
        redirect: 'error'
      });
      status = response.status;
      if (response.ok) {
        if (url.startsWith(target + '/') && response.headers.get('x-wuwish-revision') !== expected)
          throw Error('revision');
        const body = Buffer.from(await response.arrayBuffer());
        if (body.length > 0 && body.length <= 16777216) return body;
      }
      if (status < 500 && ![408, 429].includes(status)) break;
    } catch (error) {
      if (error.message === 'revision') throw Error('Deployment revision changed');
      status = 'unavailable';
    }
    await sleep(1000 * 2 ** n);
  }
  throw Error('Read failed on ' + new URL(url).hostname + ' (' + status + ')');
}
const json = async (...args) => JSON.parse(await get(...args));
async function pool(items, count, fn) {
  let i = 0;
  const result = [];
  await Promise.all(
    Array.from({ length: count }, async () => {
      while (i < items.length) {
        const index = i++;
        result[index] = await fn(items[index]);
      }
    })
  );
  return result;
}
async function products(base) {
  const page = async (n) =>
    json(base + '/images/search?business_type=rent&page_size=100&page_number=' + n);
  const first = await page(1);
  const total = first.total_count;
  assert(Number.isInteger(total) && total > 0 && total <= 10000);
  const rest = await pool(
    Array.from({ length: Math.ceil(total / 100) - 1 }, (_, k) => k + 2),
    4,
    page
  );
  const rows = [first, ...rest].flatMap((p) => {
    assert.equal(p.total_count, total);
    return p.results;
  });
  assert.equal(rows.length, total);
  assert.equal(new Set(rows.map((r) => r.image_id)).size, total);
  return rows;
}
async function carousel() {
  const [fire, slides] = await Promise.all([
    json(
      'https://firestore.googleapis.com/v1/projects/wuwish-81bc1/databases/(default)/documents/banners?pageSize=100',
      { 'X-Goog-Api-Key': firebase }
    ),
    json(target + '/api/banners')
  ]);
  assert(!fire.nextPageToken);
  assert.equal(fire.documents.length, 7);
  assert.equal(slides.length, 7);
  const matches = await pool(slides, 2, async ({ key, order, imageAlt, image }) => {
    assert(/^banner-[1-7]$/.test(key));
    const fields = fire.documents.find((r) => r.name.endsWith('/' + key))?.fields;
    assert(
      fields &&
        Number(fields.order.integerValue) === order &&
        imageAlt === (fields.imageAlt?.stringValue ?? '')
    );
    const url = new URL(fields.downloadURL.stringValue);
    assert(
      url.origin === 'https://firebasestorage.googleapis.com' &&
        decodeURIComponent(url.pathname) ===
          '/v0/b/wuwish-81bc1.firebasestorage.app/o/banners/' + key
    );
    assert(image.startsWith(bucket));
    const [a, b] = await Promise.all([get(url.href), get(image)]);
    assert.equal(sha(a), sha(b));
    return { key, order, imageAlt, hash: sha(a) };
  });
  assert.equal(new Set(matches.map((m) => m.key)).size, 7);
  assert.deepEqual(
    matches.map((m) => m.order),
    [1, 2, 3, 4, 5, 6, 7]
  );
  return matches;
}
async function check() {
  const [a, b, banners] = await Promise.all([
    products(source),
    products(target + '/api'),
    carousel()
  ]);
  const differences = [];
  const seen = new Set();
  const rows = a.map(({ image_id: id, info, image_path }, i) => {
    assert(/^[a-f0-9]{32}$/.test(id));
    assert(
      image_path.startsWith('images/' + id + '.') &&
        /^images\/[a-f0-9]{32}\.(png|jpe?g|webp|gif)$/i.test(image_path)
    );
    const next = b[i];
    if (corrections.has(id) && info.category === '卡通/動漫') {
      info.category = 'cartoonsanimations';
      seen.add(id);
    }
    if (id !== next?.image_id || !isDeepStrictEqual(info, next?.info)) differences.push(id);
    return { id, info, oldPath: image_path, newPath: next?.image_path?.split('?')[0] };
  });
  console.log('Catalog', {
    old: a.length,
    next: b.length,
    changedPositions: differences.length,
    corrections: seen.size,
    banners: banners.length
  });
  if (differences.length || a.length !== b.length || seen.size !== corrections.size)
    throw Error('Review changed catalog before switching');
  const signature = sha(JSON.stringify({ rows, banners }));
  console.log('Metadata and banner signature', signature);
  if (process.env.WUWISH_BASELINE && process.env.WUWISH_BASELINE !== signature)
    throw Error('Changed since backup');
  return { a, b, signature };
}
async function main() {
  if (!firebase || !/^[a-f0-9]{40}$/.test(expected ?? ''))
    throw Error('Set NEXT_PUBLIC_FIREBASE_API_KEY and WUWISH_EXPECTED_REVISION');
  const { a, b, signature } = await check();
  if (!full) {
    console.log('Product bytes not requested. Use --full during the write freeze.');
    return;
  }
  let verified = 0;
  await pool(
    a.map((_, i) => i),
    6,
    async (i) => {
      const url = b[i].image_path;
      assert(url.startsWith(bucket));
      const [left, right] = await Promise.all([get(source + '/' + a[i].image_path), get(url)]);
      if (sha(left) !== sha(right)) throw Error('Image mismatch for ' + a[i].image_id);
      if (++verified % 250 === 0) console.log('Verified', verified);
    }
  );
  assert.equal((await check()).signature, signature);
  console.log('Matched product images', verified);
}
main().catch((e) => {
  console.error(e.name, e.name === 'Error' ? e.message : 'Check failed, stop before switching.');
  process.exitCode = 1;
});

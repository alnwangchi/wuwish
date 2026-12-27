// Start after next build. Only GETs against the preview and published catalog assets.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const isolated = process.argv.includes('--isolated');
const deployed = process.env.CHECK_VERCEL === 'true';
if (isolated && deployed) throw Error('Isolated tests cannot target Vercel');
const previewOrigins = {
  'preview/supabase-storefront':
    'https://wuwish-kttm-git-preview-supabase-st-938902-alnwangchis-projects.vercel.app',
  'upgrade/stack-v1': 'https://wuwish-kttm-git-upgrade-stack-v1-alnwangchis-projects.vercel.app'
};
const origin = deployed ? previewOrigins[process.env.GITHUB_REF_NAME] : 'http://127.0.0.1:3200';
if (!origin) throw Error('No preview configured for this branch');
const storage = 'https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/';

async function get(path) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(25000) });
  assert.equal(response.status, 200, path + ' HTTP ' + response.status);
  if (deployed)
    assert.equal(
      response.headers.get('x-wuwish-revision'),
      process.env.GITHUB_SHA,
      'Deployment changed during verification'
    );
  return response;
}

async function image(url) {
  assert.ok(url.startsWith(storage), 'Unexpected image origin');
  const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^image\//);
  assert.ok((await res.arrayBuffer()).byteLength > 0);
}

async function check() {
  const home = await get('/');
  assert.match(home.headers.get('x-robots-tag') || '', /noindex/);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(home.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);
  assert.equal(home.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  const html = await home.text();
  assert.ok(html.includes(storage + 'public/wuwish-site/'));
  const preloads = html.match(/<link[^>]*as="image"[^>]*>/g) ?? [];
  assert.equal(preloads.length, 1);
  assert.match(preloads[0], /main_logo\.png/);
  console.log('Headers OK: security policy, preview isolation and logo preload');
  const search = async (q) => (await get('/api/images/search?' + q)).json();
  const list = await search('page_size=25');
  assert.equal(list.total_count, 4485);
  assert.equal(list.results.length, 25);
  assert.equal((await search('page_number=180')).results.length, 10);
  assert.equal((await search('business_type=sell')).total_count, 0);
  const cartoon = await search('category=cartoonsanimations&page_size=1');
  assert.equal(cartoon.total_count, 1023);
  assert.equal((await search('category=' + encodeURIComponent('卡通/動漫'))).total_count, 0);
  const disney = await search('category=disney&page_size=1');
  const first = disney.results[0];
  const detail = await (await get('/api/images/' + first.image_id + '?details=true')).json();
  assert.equal(detail.image_id, first.image_id);
  assert.deepEqual(detail.info, first.info);
  assert.ok(
    (await search('is_search_bar=true&name=' + encodeURIComponent(first.info.name))).total_count
  );
  assert.ok((await search('category=popular-recommendations&newest=true')).results.length);
  assert.equal((await search('is_random=true&page_size=10')).results.length, 10);
  await image(detail.image_path);
  const banners = await (await get('/api/banners')).json();
  assert.equal(banners.length, 7);
  await Promise.all(banners.map((row) => image(row.image)));
  for (const path of [
    '/product-rent/disney',
    '/product-rent/disney/' + first.image_id,
    '/search?keyword=disney',
    '/login',
    '/faq',
    '/rent-process'
  ])
    await get(path);
  assert.equal((await fetch(origin + '/api/session')).status, 401);
  console.log(
    'Storefront OK: 4485 rentals, no sale items, search, order, detail, 7 banners and images'
  );
}

async function verify() {
  if (isolated) return require('./browser.cjs').browserCheck(origin, true);
  await check();
  if (process.env.CHECK_BROWSER === 'true') await require('./browser.cjs').browserCheck(origin);
}

async function main() {
  if (deployed) {
    const sha = process.env.GITHUB_SHA;
    if (!sha) throw Error('Expected a GitHub Actions commit');
    for (let attempt = 0; attempt < 30; ++attempt) {
      const response = await fetch(origin + '/', {
        method: 'HEAD',
        signal: AbortSignal.timeout(15000)
      }).catch(() => null);
      if (response?.ok && response.headers.get('x-wuwish-revision') === sha) {
        console.log('Testing deployed Vercel revision', sha);
        return verify();
      }
      if (attempt % 5 === 0)
        console.log(
          'Waiting for Vercel',
          response?.status,
          response?.headers.get('x-wuwish-revision')?.slice(0, 7)
        );
      await delay(10000);
    }
    throw Error('The preview URL did not serve the expected revision');
  }
  const app = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3200'],
    { stdio: 'inherit' }
  );
  try {
    let ready = false;
    for (let i = 0; i < 60; ++i) {
      if (app.exitCode !== null) throw new Error('Preview server failed to start');
      const response = await fetch(origin + '/api/session', {
        signal: AbortSignal.timeout(1500)
      }).catch(() => null);
      if (response?.status === 401) {
        ready = true;
        break;
      }
      await delay(300);
    }
    if (!ready || app.exitCode !== null) throw Error('Local preview did not become ready');
    await verify();
  } finally {
    app.kill();
  }
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});

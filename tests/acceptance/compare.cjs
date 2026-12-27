// Explicit, read-only pre-cutover check. Never print signed URLs or customer data.
const { chromium } = require('playwright-core');
const { isDeepStrictEqual: equal } = require('node:util');
const { readFileSync } = require('node:fs');
const slugify = require('slugify');

const sites = [
  'https://www.wuwish.com.tw',
  'https://wuwish-kttm-git-upgrade-stack-v1-alnwangchis-projects.vercel.app'
];
const api = [sites[0] + ':9527', sites[1] + '/api'];
const categories = [...readFileSync('src/constants/categories.ts', 'utf8').matchAll(/en: '([^']+)'/g)]
  .map(([, en]) => slugify(en, { lower: true }));
const log = (name, value) => console.log('QA ' + name + ' ' + JSON.stringify(value));
const ids = (rows) => rows.map((r) => r.image_id);
const both = (fn) => Promise.all([fn(0), fn(1)]);
const quantiles = (values) => {
  const sorted = values.slice().sort((a, b) => a - b);
  return [values.length, ...[0.5, 0.95].map((p) => sorted[Math.ceil(values.length * p) - 1])];
};
async function read(url) {
  const start = performance.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(18000), redirect: 'error' });
  const first = performance.now();
  if (!response.ok) throw Error('HTTP ' + response.status);
  if (url.startsWith(sites[1] + '/') && process.env.GITHUB_SHA &&
      response.headers.get('x-wuwish-revision') !== process.env.GITHUB_SHA) throw Error('Revision changed');
  const data = Buffer.from(await response.arrayBuffer());
  return { data, first: Math.round(first - start), end: Math.round(performance.now() - start) };
}
async function query(i, params) {
  const q = new URLSearchParams({ page_size: 25, page_number: 1, ...params });
  const reply = await read(api[i] + '/images/search?' + q);
  return { ...JSON.parse(reply.data), ms: reply.end };
}
const rent = { business_type: 'rent' };

async function inventory() {
  const rows = [[], []], timings = [[], []];
  let totals;
  for (let page = 1; page <= 50; page++) {
    const pair = await both((i) => query(i, { ...rent, page_size: 100, page_number: page }));
    totals ??= pair.map((r) => r.total_count);
    pair.forEach((r, i) => {
      rows[i].push(...r.results);
      timings[i].push(r.ms);
    });
    if (rows.every((r, i) => r.length >= totals[i])) break;
  }
  const [old, next] = rows;
  const maps = rows.map((r) => new Map(r.map((x) => [x.image_id, x])));
  const missing = rows.map((r, i) => r.filter((x) => !maps[1-i].has(x.image_id)).length);
  let corrected = 0, changed = 0, moved = 0;
  const fields = {};
  old.forEach((row, pos) => {
    const other = maps[1].get(row.image_id);
    if (!other) return;
    if (row.image_id !== next[pos]?.image_id) moved++;
    const a = { ...row.info }, b = other.info;
    if (a.category?.includes('卡通/動漫') && a.category.replaceAll('卡通/動漫', 'cartoonsanimations') === b.category) {
      corrected++;
      a.category = b.category;
    }
    if (!equal(a, b)) {
      changed++;
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!equal(a[k], b[k])) fields[k] = (fields[k] || 0) + 1;
      }
    }
  });
  log('catalog', { totals, counts: rows.map((r) => r.length), unique: maps.map((m) => m.size),
    missing, moved, corrected, changed, fields, ms: timings.map(quantiles) });
  if (missing.some(Boolean) || changed || moved || maps.some((m,i) => m.size !== totals[i])) process.exitCode = 1;
}

async function filters() {
  const checks = [];
  for (const category of categories) {
    const popular = category === 'popular-recommendations';
    const base = { ...rent, category };
    const [a,b] = await both((i) => query(i, i && popular ? { ...base, newest: true } : base));
    let expected = a.results;
    if (popular && a.total_count > 0) {
      const last = Math.ceil(a.total_count / 25);
      const previous = last > 1 ? (await query(0, { ...base, page_number: last - 1 })).results : [];
      expected = previous.concat((await query(0, { ...base, page_number: last })).results).reverse().slice(0,25);
    }
    checks.push([category, a.total_count, b.total_count, equal(ids(expected), ids(b.results))]);
  }
  log('categories', checks);
  if (checks.length !== 25 || checks.some(([key,a,b,same]) =>
    key === 'cartoonsanimations' ? b !== a+5 : a !== b || !same)) process.exitCode = 1;
  const queries = ['公主','disney','001','wuwish-nomatch-20261228'].map((name) =>
    ({ name, title: name, number: name, is_search_bar: true }));
  queries.push({ ...rent, category: 'disney', page_number: 2 }, { ...rent, page_number: 180 },
    { ...rent, page_number: 181 });
  for (const q of queries) {
    const [a,b] = await both((i) => query(i,q));
    if (a.total_count !== b.total_count || !equal(ids(a.results),ids(b.results))) process.exitCode = 1;
    log('filter', [q.name || q.page_number, a.total_count, b.total_count, a.results.length, b.results.length,
      equal(ids(a.results),ids(b.results))]);
  }
}

function imageUrl(i, row) {
  const url = new URL(row.image_path, api[i] + '/');
  if (url.origin !== (i ? 'https://fxxayzfxciqugemtwepo.supabase.co' : api[0])) throw Error('Image origin');
  return url.href;
}
async function latency(pair) {
  for (const [name, urls] of Object.entries({
    page1: api.map((v) => v + '/images/search?business_type=rent&page_size=25&page_number=1'),
    page180: api.map((v) => v + '/images/search?business_type=rent&page_size=25&page_number=180'),
    detail: api.map((v) => v + '/images/' + pair[0].image_id + '?details=true'),
    image: pair.map((r,i) => imageUrl(i,r))
  })) {
    const series = [[], []];
    for (let j=0;j<10;j++) {
      const samples = await both((i) => read(urls[i]));
      if (name === 'image' && j === 0) {
        const same = samples[0].data.equals(samples[1].data);
        log('imageMatch', [same, samples[0].data.length]);
        if (!same) process.exitCode = 1;
      }
      samples.forEach((r,i) => series[i].push([r.first,r.end]));
    }
    log(name, series.map((s) => [quantiles(s.map((v) => v[0])),quantiles(s.map((v) => v[1]))]));
  }
}

function observe() {
  window.metrics = { lcp: null, cls: 0 };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.metrics.lcp = Math.round(e.startTime);
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  let first = 0, last = 0, score = 0;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      if (e.startTime - last >= 1000 || e.startTime - first >= 5000) {
        score = 0;
        first = e.startTime;
      }
      score += e.value;
      last = e.startTime;
      window.metrics.cls = Math.max(window.metrics.cls, score);
    }
  }).observe({ type: 'layout-shift', buffered: true });
}
function collect() {
  const nav = performance.getEntriesByType('navigation')[0];
  const links = [...document.links].map((a) => a.pathname);
  const cards = links.filter((s) => /^\/product-rent\/[^/]+\/[^/]+/.test(s));
  const visible = [...document.images].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width && r.height && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0;
  });
  return {
    ttfb: Math.round(nav.responseStart),
    lcp: window.metrics.lcp,
    cls: +window.metrics.cls.toFixed(4),
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    missing: visible.filter((e) => !e.naturalWidth).map((e) =>
      [e.complete, e.getAttribute('width'), (e.alt || '').slice(0,30), new URL(e.src,location.href).hostname]),
    broken: visible.filter((e) => !e.naturalWidth).length,
    route: location.pathname,
    cards,
    banners: document.querySelectorAll('.slick-dots li').length,
    title: document.title,
    text: document.body.innerText.replace(/\s+/g,''),
    nav: [...new Set(links.filter((s) => /^\/(faq|rent-process|product-rent(\/[^/]+)?)$/.test(s)))].sort(),
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    schemas: [...document.querySelectorAll('script[type="application/ld+json"]')].map((el) => {
      try { return JSON.parse(el.textContent)['@type']; } catch { return 'invalid'; }
    })
  };
}

async function visit(page, i, path, target) {
  const response = await page.goto(sites[i] + path, { waitUntil: 'domcontentloaded', timeout: 25000 });
  if (i && process.env.GITHUB_SHA && response.headers()['x-wuwish-revision'] !== process.env.GITHUB_SHA)
    throw Error('Revision changed');
  let ready = true;
  if (target) {
    ready = await page.waitForFunction((selector) => [...document.querySelectorAll(selector)]
      .some((e) => e.naturalWidth && e.getBoundingClientRect().width &&
        (!selector.startsWith('a[') || /^\/product-rent\/[^/]+\/[^/]+/.test(e.closest('a').pathname))), target, { timeout: 12000 })
      .then(() => true, () => false);
  }
  const loaded = await page.waitForLoadState('load',{timeout: 10000}).then(() => true, () => false);
  // Same measurement window after load and first content, before automatic carousel advance.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 1300)));
  let r = await page.evaluate(collect);
  if (r.broken) {
    // A lazy image with naturalWidth=0 may still be downloading.
    await page.waitForFunction(() => [...document.images].every((e) => {
      const b = e.getBoundingClientRect();
      return e.naturalWidth || !b.width || !b.height || b.top >= innerHeight ||
        b.bottom <= 0 || b.right <= 0 || b.left >= innerWidth;
    }), null, {timeout: 7000}).catch(() => {});
    const final = await page.evaluate(collect);
    if (!final.broken) log('late', [i,path,r.broken]);
    r = final;
  }
  if (response.status() !== 200 || !ready || !loaded || !r.lcp || r.broken || r.overflow) {
    log('issue', [i,path,response.status(),ready,loaded,r.broken,r.overflow,r.lcp,r.missing]);
    process.exitCode = 1;
  }
  return r;
}

async function compareBrowser(id) {
  const browser = await chromium.launch({channel:'chrome'});
  log('Chrome', browser.version());
  const card = 'a[href*="/product-rent/"] img';
  const routes = [
    ['/', '.slick-active img'],
    ['/product-rent/disney', card],
    ['/product-rent/disney/' + id, 'img[width="460"]'],
    ['/product-rent'], ['/product-rent/disney?page=2', card],
    ['/product-rent/popular-recommendations', card],
    ['/search?keyword=公主',card], ['/search?keyword=wuwish-nomatch-20261228'],
    ['/about'], ['/faq'], ['/rent-process'], ['/login'], ['/dashboard/list']
  ];
  try {
    for (const width of [1440,390]) {
      for (const [idx,[path, target]] of routes.entries()) {
        const first = [], samples = [[],[]], warm = [[],[]];
        for (let n=0; n<(idx<3 ? 3 : 1); n++) {
          for (const i of n%2 ? [1,0] : [0,1]) {
            const mobile = width === 390;
            const page = await browser.newPage({
              viewport: { width, height: mobile ? 844 : 900 }, locale: 'zh-TW', isMobile: mobile, hasTouch: mobile
            });
            try {
              const cdp = await page.context().newCDPSession(page);
              await cdp.send('Network.enable');
              await cdp.send('Network.setBlockedURLs',{urls:['*googletagmanager.com/*','*google-analytics.com/*','*tawk.to/*','*facebook.net/*']});
              await page.addInitScript(observe);
              for (const set of idx<3 ? [samples,warm] : [samples]) {
                const r = await visit(page,i,path,target);
                first[i] ??= r;
                set[i].push([r.ttfb,r.lcp,r.cls]);
              }
            } catch(e) {
              log('error',[width,path,i,e.name,e.message === 'Revision changed' ? 'revision' : 'navigation']);
              process.exitCode = 1;
            } finally { await page.close(); }
          }
        }
        if (idx<3) log('perf',[width,idx,samples,warm]);
        if (first[0] && first[1]) {
          const [a,b] = first;
          const differences = ['route','cards','banners','title','text','nav','canonical','schemas']
            .filter((k) => !equal(a[k],b[k]));
          if (differences.some((k) => ['route','text','nav','banners'].includes(k) || (k==='cards' && idx!==2)))
            process.exitCode = 1;
          log('page',[width,idx,first.map((r) => [r.cards.length,r.banners,r.route]),differences]);
          if (differences.includes('nav')) log('nav',[idx,a.nav.filter((x)=>!b.nav.includes(x)),b.nav.filter((x)=>!a.nav.includes(x))]);
        }
      }
    }
  } finally { await browser.close(); }
}

async function check(label, fn) {
  try { await fn(); } catch (e) {
    log('failed',[label, e.cause?.code || e.name, /^HTTP \d+$/.test(e.message) ? e.message : 'check failed']);
    process.exitCode = 1;
  }
}
async function main() {
  const seed = (await query(1,{...rent,category:'disney'})).results[0];
  if (!/^[a-f0-9]{32}$/.test(seed.image_id)) throw Error('Invalid sample');
  await check('browser', () => compareBrowser(seed.image_id));
  await check('inventory', inventory);
  await check('filters', filters);
  await check('latency', async () => {
    const old = (await query(0,{...rent,category:'disney'})).results[0];
    if (old.image_id !== seed.image_id) throw Error('Different sample');
    await latency([old,seed]);
  });
}
main().catch(() => {
  log('failed','sample unavailable');
  process.exitCode = 1;
});

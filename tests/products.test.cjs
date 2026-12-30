const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');

// Run pure TypeScript modules without starting Next, importing UI, or calling a live API.
function load(name, overrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', name + '.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true
    }
  });
  const exports = {};
  new Function('exports', 'require', outputText)(
    exports,
    (id) => overrides[id] ?? (id.startsWith('@/') ? load(id.slice(2), overrides) : require(id))
  );
  return exports;
}

const { productFormData, editDefaults, createSchema, editSchema } = load(
  'features/admin/products/productForm'
);
const { productCard, generateImgAlt } = load('features/catalog/productCard');
const { pageQuery } = load('features/catalog/queries');
const item = {
  image_id: 'a'.repeat(32),
  image_path: 'test.jpg',
  info: {
    name: '服裝',
    title: '測試',
    business_type: 'rent',
    number: '0012',
    category: 'disney,halloween',
    price: '詢價'
  }
};

test('only popular recommendations reverse the catalog ordering', () => {
  const page = { page_size: 25, page_number: 2, business_type: 'rent' };
  assert.deepEqual(pageQuery('category', 'disney', 2), { ...page, category: 'disney' });
  assert.deepEqual(pageQuery('category', 'popular-recommendations', 2), {
    ...page,
    category: 'popular-recommendations',
    newest: true
  });
});
test('keyword search preserves all three fields and the page', () => {
  const value = 'A&B #01';
  assert.deepEqual(pageQuery('keyword', value, 3), {
    page_size: 25,
    page_number: 3,
    name: value,
    title: value,
    number: value,
    is_search_bar: true
  });
});
test('search links use the first category, related links retain the route category', () => {
  assert.equal(productCard(item).href, '/product-rent/disney/' + item.image_id);
  assert.equal(productCard(item, 'halloween').href, '/product-rent/halloween/' + item.image_id);
});
test('metadata edits preserve leading zeroes, multiselect order and omitted fields', () => {
  const values = editDefaults(item);
  assert.deepEqual(values.category, ['disney', 'halloween']);
  const data = productFormData({ ...values, depot: '' });
  assert.deepEqual(Object.fromEntries(data), {
    name: '服裝',
    title: '測試',
    business_type: 'rent',
    number: '0012',
    category: 'disney,halloween',
    depot: ''
  });
});
test('legacy edits preserve omitted fields, empty titles and original images', () => {
  const original = editDefaults({
    ...item,
    info: { ...item.info, category: 'disney, disney,halloween', title: '', depot: 'A1' }
  });
  assert.deepEqual(original.category, ['disney', 'halloween']);
  assert.ok(editSchema.isValidSync(original, { context: { titleRequired: false } }));
  assert.ok(!editSchema.isValidSync(original));
  assert.ok(!editSchema.isValidSync({ ...editDefaults(item), name: '   ' }));
  const metadata = productFormData({ ...original, depot: '' }, undefined, original);
  assert.deepEqual(Object.fromEntries(metadata), { business_type: 'rent', depot: '' });
  const image = new File(['png'], 'new.png');
  const replaced = productFormData(original, image, original);
  assert.deepEqual([...replaced.keys()], ['business_type', 'image']);
  assert.equal(replaced.get('image').name, 'new.png');
  const changed = productFormData({ ...original, category: ['disney'] }, undefined, original);
  assert.equal(changed.get('category'), 'disney');
});

test('image is mandatory on upload and optional on edit, both limit categories to four', () => {
  const values = editDefaults(item);
  const image = new File(['png'], 'test.png');
  assert.ok(editSchema.isValidSync(values));
  assert.ok(!createSchema.isValidSync({ ...values, image: [] }));
  assert.ok(createSchema.isValidSync({ ...values, image: [image] }));
  for (const category of [[], ['a', 'b', 'c', 'd', 'e']]) {
    for (const schema of [createSchema, editSchema])
      assert.ok(!schema.isValidSync({ ...values, category, image: [image] }));
  }
  assert.equal(productFormData(values, image).get('image').name, image.name);
});

const { QueryClient, QueryObserver } = require('@tanstack/react-query');

function queries(t, searchProducts) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  t.after(() => client.clear());
  const options = load('queries/storefront', {
    '@/services/products': { searchProducts, getProduct: async () => item },
    '@/services/banners': { getBanners: async () => [{ key: 'banner-1' }] }
  });
  return { client, ...options };
}

test('equivalent reads share a request, pages and admin filters stay separate', async (t) => {
  const calls = [];
  const { client, productListOptions: list } = queries(t, async (params) => {
    calls.push(params);
    return { results: [item], total_count: 1 };
  });
  const params = pageQuery('category', 'disney', 1);
  const first = list(params);
  await Promise.all([client.fetchQuery(first), client.fetchQuery(list({ ...params }))]);
  await client.fetchQuery(first);
  assert.equal(calls.length, 1);
  await client.fetchQuery(list({ ...params, page_number: 2 }));
  await client.fetchQuery(list({ ...params, category: 'halloween' }));
  await client.fetchQuery(list(params, 'admin'));
  await client.fetchQuery(list(params, 'admin'));
  assert.equal(calls.length, 5);
  assert.equal(list({ ...params, is_random: true }).gcTime, 0);
  client.setQueryData(
    first.queryKey,
    { results: [], total_count: 0 },
    { updatedAt: Date.now() - 31_000 }
  );
  await client.fetchQuery(first);
  assert.equal(calls.length, 6);
});

test('leaving a list aborts its outstanding request without caching a failure', async (t) => {
  let signal;
  const { client, productListOptions } = queries(t, (_, s) => {
    signal = s;
    return new Promise((_, reject) =>
      s.addEventListener('abort', () => reject(s.reason), { once: true })
    );
  });
  const options = productListOptions(pageQuery('keyword', '公主', 1));
  const observer = new QueryObserver(client, options);
  const unsubscribe = observer.subscribe(() => {});
  assert.equal(signal.aborted, false);
  unsubscribe();
  assert.equal(signal.aborted, true);
  assert.equal(client.getQueryState(options.queryKey).fetchStatus, 'idle');
  assert.equal(client.getQueryState(options.queryKey).error, null);
});

test('publishing products refreshes the active list, evicts old details and preserves banners', async (t) => {
  let count = 0;
  const { client, productListOptions, productOptions, bannerOptions, refreshAfterWrite } = queries(
    t,
    async () => ({ results: [], total_count: ++count })
  );
  const options = productListOptions(pageQuery('category', 'disney', 1));
  const observer = new QueryObserver(client, options);
  const unsubscribe = observer.subscribe(() => {});
  t.after(unsubscribe);
  const detail = productOptions(item.image_id);
  await Promise.all([
    client.fetchQuery(options),
    client.fetchQuery(detail),
    client.fetchQuery(bannerOptions)
  ]);
  await refreshAfterWrite(client, 'products');
  assert.equal(client.getQueryData(options.queryKey).total_count, 2);
  assert.equal(client.getQueryData(detail.queryKey), undefined);
  assert.ok(client.getQueryData(bannerOptions.queryKey));
  await refreshAfterWrite(client, 'banners');
  assert.equal(client.getQueryData(bannerOptions.queryKey), undefined);
  assert.equal(count, 2);
});

test('product image descriptions resolve single and multiple category slugs', () => {
  assert.match(
    generateImgAlt('服裝租借 ', 'popular-recommendations', '測試', '服裝'),
    /熱門推薦類別/
  );
  assert.match(productCard(item, 'halloween').alt, /Disney • 萬聖節類別/);
});

const { atMigration, inventoryRows, percentage } = load('features/admin/products/inventory');
test('inventory compares distinct products per category and preserves small and empty rows', () => {
  const initial = inventoryRows(atMigration);
  assert.equal(initial.length, 25);
  assert.equal(
    initial.reduce((sum, r) => sum + r.count, 0),
    5750
  );
  assert.equal(initial.find((r) => r.label === '男中式傳統').count, 398);
  assert.equal(initial[0].count, 1023);
  assert.equal(percentage(initial.at(-1).share), '<0.1%');
  const updated = inventoryRows({ total: 2, multiple: 1, categories: { disney: 1, halloween: 2 } });
  assert.equal(updated[0].label, '萬聖節');
  assert.equal(updated[0].change, 2 - 485);
  assert.equal(percentage(updated[1].share), '50.0%');
  assert.equal(updated[2].count, 0);
  assert.ok(inventoryRows({ total: 0, multiple: 0, categories: {} }).every((r) => r.share === 0));
});

test('upload rejects blank fields and preserves leading zeroes in the product code', () => {
  const values = { ...editDefaults(item), image: [new File(['a'], 'a.png')] };
  assert.equal(createSchema.isValidSync({ ...values, title: '  ' }), false);
  assert.equal(createSchema.isValidSync({ ...values, name: '  ' }), false);
  assert.equal(createSchema.validateSync(values).number, '0012');
});

// Run with node --test tests/storefront.test.cjs. No network or database credentials.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NextRequest } = require('next/server');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

function compile(file) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file + '.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true
    }
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (id) => {
    if (id === 'server-only') return {};
    if (id === '@/server/supabase' || id === './supabase') return backend;
    return id.startsWith('@/') ? compile(id.slice(2)) : require(id);
  });
  return exports;
}
const backend = compile('server/supabase');
const products = compile('app/api/images/[[...path]]/route');
const banners = compile('app/api/banners/route');
const session = compile('app/api/session/route');
const id = 'a'.repeat(32);
const row = { image_id: id, image_path: 'rent/test.jpg', info: { name: '測試' } };
const request = (url, method = 'GET', body, headers = {}) =>
  new NextRequest('https://example.org/api/' + url, {
    method,
    body,
    headers: {
      host: 'example.org',
      ...(method === 'GET' ? {} : { origin: 'https://example.org' }),
      ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}),
      ...headers
    }
  });
function api(t, handler) {
  return t.mock.method(global, 'fetch', async (url, opts) => {
    const { hostname, pathname } = new URL(url);
    assert.equal(hostname, 'fxxayzfxciqugemtwepo.supabase.co');
    assert.match(opts.headers.get('apikey'), /^sb_publishable_/);
    if (pathname.includes('/object/sign/'))
      return Response.json(
        JSON.parse(opts.body)
          .paths.reverse()
          .map((path) => ({
            path,
            signedURL: '/object/sign/wuwish-rent-import/' + path + '?token=temp'
          }))
      );
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body;
    return Response.json(handler(pathname, body, opts));
  });
}
test('search filters, pagination and private image URLs', async (t) => {
  const calls = api(t, (url, { q }) => {
    assert.equal(url, '/rest/v1/rpc/catalog_search');
    assert.equal(q.category, 'disney');
    assert.equal(q.newest, true);
    assert.equal(q.page_number, 2);
    return { results: [row], total_count: 150 };
  });
  const result = await products.GET(
    request('images/search?category=disney&newest=true&page_number=2')
  );
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.total_count, 150);
  assert.equal(data.results[0].image_id, id);
  assert.match(
    data.results[0].image_path,
    /supabase.co\/storage\/v1\/object\/sign\/wuwish-rent-import\/rent\/test.jpg/
  );
  assert.equal(calls.mock.callCount(), 2);
});
test('no signing on empty page, invalid pagination or missing product', async (t) => {
  const calls = api(t, () => ({ results: [], total_count: 0 }));
  assert.equal((await products.GET(request('images/search?page_size=101'))).status, 400);
  assert.equal((await products.GET(request('images/search?page_number=0'))).status, 400);
  assert.equal((await products.GET(request('images/' + id + '?details=true'))).status, 404);
  assert.deepEqual(await (await products.GET(request('images/search'))).json(), {
    results: [],
    total_count: 0
  });
  assert.equal(calls.mock.callCount(), 2);
});
test('detail and raw image requests preserve ID', async (t) => {
  api(t, (url, { q }) => {
    assert.equal(q.image_id, id);
    return { results: [row], total_count: 1 };
  });
  assert.deepEqual(
    (await (await products.GET(request('images/' + id + '?details=true'))).json()).info,
    row.info
  );
  assert.equal((await products.GET(request('images/' + id + '.jpg'))).status, 307);
});
test('banners preserve order even if signing response is reversed', async (t) => {
  api(t, () =>
    Array.from({ length: 7 }, (_, i) => ({
      key: 'banner-' + (i + 1),
      order: i + 1,
      image_path: 'banner/' + i + '.png'
    }))
  );
  const rows = await (await banners.GET()).json();
  assert.equal(rows.length, 7);
  assert.match(rows[0].image, /banner\/0.png/);
});
test('all unauthenticated mutations and legacy account cookies fail closed', async (t) => {
  const calls = api(t, () => {
    throw Error('Unexpected call');
  });
  for (const [routes, method, url] of [
    [products, 'POST', 'images/upload'],
    [products, 'PUT', 'images/' + id],
    [products, 'DELETE', 'images'],
    [products, 'DELETE', 'images/' + id],
    [banners, 'PUT', 'banners'],
    [banners, 'POST', 'banners'],
    [session, 'PUT', 'session'],
    [session, 'GET', 'session']
  ]) {
    assert.equal(
      (await routes[method](request(url, method, undefined, { cookie: 'account=admin' }))).status,
      401
    );
  }
  assert.equal(calls.mock.callCount(), 0);
});
test('ordinary accounts cannot publish even if user metadata claims admin', async (t) => {
  api(t, () => ({ app_metadata: {}, user_metadata: { wuwish_admin: true } }));
  assert.equal(
    (
      await products.DELETE(
        request('images/' + id, 'DELETE', undefined, { cookie: 'wuwish_session=mock' })
      )
    ).status,
    403
  );
});
test('admin edit preserves omitted fields and does not upload a new image', async (t) => {
  const calls = api(t, (url, body, opts) => {
    assert.equal(opts.headers.get('Authorization'), 'Bearer mock');
    if (url === '/auth/v1/user') return { app_metadata: { wuwish_admin: true } };
    assert.deepEqual(body, {
      action: 'update',
      payload: { image_id: id, info: { name: '測試', category: 'disney,halloween' } }
    });
    return { image_id: id };
  });
  const form = new FormData();
  form.set('name', '測試');
  form.set('category', 'disney,halloween');
  assert.equal(
    (await products.PUT(request('images/' + id, 'PUT', form, { cookie: 'wuwish_session=mock' })))
      .status,
    200
  );
  assert.equal(calls.mock.callCount(), 2);
});

test('admin upload stages a new private object before publishing its metadata', async (t) => {
  const observed = [];
  api(t, (url, body, opts) => {
    observed.push(url);
    if (url === '/auth/v1/user') return { app_metadata: { wuwish_admin: true } };
    if (url.startsWith('/storage/')) {
      assert.match(
        url,
        /^\/storage\/v1\/object\/wuwish-rent-import\/edits\/[\da-f-]+\/[a-f0-9]{64}\.png$/
      );
      assert.equal(opts.headers.get('Content-Type'), 'image/png');
      assert.ok(body instanceof Uint8Array);
      assert.deepEqual(body, new Uint8Array(image));
      return { Key: 'new' };
    }
    assert.equal(body.action, 'create');
    assert.ok(observed[1].endsWith(body.payload.path));
    return { image_id: id };
  });
  const data = new FormData();
  const image = fs.readFileSync(path.join(__dirname, '../src/assets/img/ball_icon.png'));
  data.set('image', new File([image], 'upload.png'));
  data.set('name', '測試');
  data.set('title', '測試');
  data.set('category', 'disney');
  const response = await products.POST(
    request('images/upload', 'POST', data, { cookie: 'wuwish_session=mock' })
  );
  assert.equal(response.status, 200);
  assert.equal(observed.length, 3);
});
test('bulk delete uses a single transaction and a foreign origin cannot trigger it', async (t) => {
  const ids = [id, 'b'.repeat(32)];
  const calls = api(t, (url, body) => {
    if (url === '/auth/v1/user') return { app_metadata: { wuwish_admin: true } };
    assert.deepEqual(body, { action: 'delete', payload: { image_ids: ids } });
    return { deleted: 2 };
  });
  const body = JSON.stringify({ image_ids: ids });
  const headers = { cookie: 'wuwish_session=mock' };
  assert.equal(
    (
      await products.DELETE(
        request('images', 'DELETE', body, { ...headers, origin: 'https://example.net' })
      )
    ).status,
    403
  );
  assert.equal((await products.DELETE(request('images', 'DELETE', body, headers))).status, 200);
  assert.equal(calls.mock.callCount(), 2);
});
test('banner reorder publishes all seven slots as one request', async (t) => {
  const slots = Array.from({ length: 7 }, (_, i) => ({ key: 'banner-' + (7 - i) }));
  api(t, (url, body) => {
    if (url === '/auth/v1/user') return { app_metadata: { wuwish_admin: true } };
    assert.deepEqual(body, { action: 'banners', payload: slots });
    return slots;
  });
  const save = (rows) =>
    banners.PUT(request('banners', 'PUT', JSON.stringify(rows), { cookie: 'wuwish_session=mock' }));
  assert.equal((await save(slots.slice(1))).status, 400);
  assert.equal((await save(slots)).status, 200);
});

test('write requests must originate from this scheme and host', async (t) => {
  const calls = api(t, () => assert.fail('No requests should leave the route'));
  for (const origin of [
    'http://example.org',
    'null',
    'bad origin',
    'https://example.org:1234',
    ''
  ]) {
    const req = request('session', 'POST', '{}', { origin });
    if (!origin) req.headers.delete('origin');
    assert.equal((await session.POST(req)).status, 403);
  }
  const cross = request('session', 'POST', '{}', { 'sec-fetch-site': 'cross-site' });
  assert.equal((await session.POST(cross)).status, 403);
  assert.equal(calls.mock.callCount(), 0);
});

test('login bounds request bodies even without Content-Length and rejects non-JSON', async (t) => {
  const calls = api(t, () => assert.fail('Unexpected auth request'));
  for (const [body, headers, status] of [
    ['{', {}, 400],
    ['null', {}, 400],
    ['{}', { 'content-type': 'text/plain' }, 415],
    ['{}', { 'content-length': '1000000' }, 413],
    [JSON.stringify({ account: 'a', password: 'x'.repeat(18000) }), {}, 413]
  ]) {
    assert.equal((await session.POST(request('session', 'POST', body, headers))).status, status);
  }
  assert.equal(calls.mock.callCount(), 0);
});

test('a successful login keeps the session token out of the response body', async (t) => {
  api(t, (path, body) => {
    assert.equal(path, '/auth/v1/token');
    assert.equal(body.email, 'admin@example.org');
    return {
      access_token: 'mock-token',
      expires_in: 3600,
      user: { email: 'admin@example.org', app_metadata: { wuwish_admin: true } }
    };
  });
  const res = await session.POST(
    request(
      'session',
      'POST',
      JSON.stringify({ account: ' admin@example.org ', password: 'fixture' })
    )
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { authenticated: true });
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.match(res.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(res.headers.get('set-cookie'), /SameSite=lax/i);
});

test('invalid categories, repeated fields and invalid images never reach Storage or catalog_write', async (t) => {
  const calls = api(t, () => ({ app_metadata: { wuwish_admin: true } }));
  const post = async (category, file, duplicate = false) => {
    const body = new FormData();
    body.set('category', category);
    body.set('title', '測試');
    body.set('name', '測試');
    if (duplicate) body.append('name', '重複');
    if (file) body.set('image', file);
    return (
      await products.POST(request('images/upload', 'POST', body, { cookie: 'wuwish_session=mock' }))
    ).status;
  };
  const invalid = new File([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], 'bad.png', {
    type: 'image/png'
  });
  for (const category of [
    '卡通/動漫',
    'disney,disney',
    'disney,,marvel',
    'disney,halloween,special,marvel,christmas',
    'constructor'
  ]) {
    assert.equal(await post(category, invalid), 400);
  }
  assert.equal(await post('disney', invalid, true), 400);
  assert.equal(await post('disney', invalid), 415);
  assert.equal(await post('disney', new File([new Uint8Array(4194305)], 'big.png')), 413);
  assert.equal(await post('disney', new File([new Uint8Array(4500000)], 'huge.png')), 413);
  for (const call of calls.mock.calls) assert.match(call.arguments[0], /\/auth\/v1\/user$/);
});

test('duplicate product IDs and invalid banner slots do not publish', async (t) => {
  const calls = api(t, () => ({ app_metadata: { wuwish_admin: true } }));
  const headers = { cookie: 'wuwish_session=mock' };
  const del = request('images', 'DELETE', JSON.stringify({ image_ids: [id, id] }), headers);
  assert.equal((await products.DELETE(del)).status, 400);
  const rows = Array.from({ length: 7 }, (_, i) => ({ key: 'banner-' + i }));
  for (const invalid of [rows[1], null, { key: 'banner-0', path: 'other.jpg' }]) {
    const body = JSON.stringify([invalid, ...rows.slice(1)]);
    assert.equal((await banners.PUT(request('banners', 'PUT', body, headers))).status, 400);
  }
  assert.equal(calls.mock.callCount(), 4);
});

test('the original username authenticates via Supabase and requires a trusted admin role', async (t) => {
  let granted = false;
  const calls = api(t, (path, body) => {
    assert.equal(path, '/auth/v1/token');
    assert.deepEqual(body, { email: 'admin@wuwish.invalid', password: 'fixture' });
    return {
      access_token: 'mock-token',
      expires_in: 3600,
      user: {
        email: 'admin@wuwish.invalid',
        app_metadata: { wuwish_admin: granted },
        user_metadata: { wuwish_admin: true }
      }
    };
  });
  const login = (account) =>
    session.POST(request('session', 'POST', JSON.stringify({ account, password: 'fixture' })));
  assert.equal((await login('invalid name')).status, 401);
  assert.equal(calls.mock.callCount(), 0);
  const denied = await login('admin');
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('set-cookie'), null);
  granted = true;
  const ok = await login(' admin ');
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /wuwish_session=mock-token/);
  assert.equal(calls.mock.callCount(), 2);
});

test('only a same-origin logout clears the dashboard cookie', async () => {
  const denied = await session.DELETE(
    request('session', 'DELETE', undefined, { origin: 'https://other.org' })
  );
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('set-cookie'), null);
  const ok = await session.DELETE(request('session', 'DELETE'));
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /wuwish_session=;.*1970/);
});

const adminUser = () => ({
  id: 'store',
  email: 'admin@wuwish.invalid',
  app_metadata: { wuwish_admin: true },
  user_metadata: {}
});
const cookie = { cookie: 'wuwish_session=old' };
const changes = {
  account: 'New_shop.1',
  currentPassword: 'fixture',
  newPassword: 'another fixture!'
};
const update = (fields = {}, headers = {}) =>
  session.PUT(
    request('session', 'PUT', JSON.stringify({ ...changes, ...fields }), { ...cookie, ...headers })
  );

test('self-service changes require same origin, a trusted role, and valid input', async (t) => {
  const user = adminUser();
  const calls = api(t, (path, body, opts) => {
    assert.equal(opts.method, 'GET');
    return user;
  });
  assert.equal((await update({}, { origin: 'https://other.org' })).status, 403);
  assert.equal(calls.mock.callCount(), 0);
  for (const input of [
    { currentPassword: '' },
    { newPassword: 'short' },
    { newPassword: '密'.repeat(25) },
    { account: 'admin', newPassword: '' },
    { account: 'other@mail.test' },
    { account: 'x y' },
    { account: null },
    { currentPassword: 'another fixture!', newPassword: 'another fixture!' }
  ])
    assert.equal((await update(input)).status, 400);
  user.app_metadata.wuwish_admin = false;
  user.user_metadata.wuwish_admin = true;
  assert.equal((await update()).status, 403);
});

test('wrong current password, mismatched identity or revoked role never updates Auth', async (t) => {
  const user = adminUser();
  let reauth;
  const calls = api(t, (path, body, opts) => {
    if (opts.method === 'GET') return user;
    assert.equal(path, '/auth/v1/token');
    if (!reauth) throw new backend.ApiError(400);
    return { access_token: 'fresh', user: reauth };
  });
  assert.equal((await update()).status, 403);
  reauth = { ...user, id: 'different' };
  assert.equal((await update()).status, 401);
  reauth = { ...user, app_metadata: {} };
  assert.equal((await update()).status, 403);
  assert.equal(calls.mock.callCount(), 6);
});

test('renaming and changing password update the same identity and invalidate old CMS cookies', async (t) => {
  const user = adminUser();
  let password = 'fixture';
  let writes = 0;
  api(t, (path, body, opts) => {
    if (path === '/auth/v1/token') {
      if (body.password !== password) throw new backend.ApiError(400);
      assert.equal(body.email, user.email);
      const claims = Buffer.from(JSON.stringify({ user_metadata: user.user_metadata })).toString(
        'base64url'
      );
      return { access_token: 'test.' + claims + '.signed', expires_in: 3600, user };
    }
    assert.equal(path, '/auth/v1/user');
    if (opts.method === 'PUT') {
      assert.match(opts.headers.get('authorization'), /^Bearer test\./);
      assert.deepEqual(Object.keys(body).sort(), ['current_password', 'data', 'password']);
      assert.equal(body.current_password, password);
      assert.equal(body.password, changes.newPassword);
      assert.deepEqual(Object.keys(body.data).sort(), ['wuwish_login', 'wuwish_version']);
      password = body.password;
      user.user_metadata = body.data;
      writes++;
    }
    return user;
  });
  const login = (account, password) =>
    session.POST(request('session', 'POST', JSON.stringify({ account, password })));
  const get = (headers) => session.GET(request('session', 'GET', undefined, headers));
  const previous = {
    cookie: (await login('admin', password)).headers.get('set-cookie').split(';')[0]
  };
  assert.deepEqual(await (await get(previous)).json(), {
    authenticated: true,
    account: 'admin',
    canRename: true
  });
  const response = await update({
    id: 'other',
    email: 'other@example.org',
    app_metadata: { wuwish_admin: false }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { authenticated: false });
  assert.match(response.headers.get('set-cookie'), /wuwish_session=;.*1970/);
  assert.equal(writes, 1);
  assert.equal((await get(previous)).status, 401);
  assert.equal(
    (await products.DELETE(request('images/' + id, 'DELETE', undefined, previous))).status,
    401
  );
  assert.equal((await login('admin', password)).status, 401);
  assert.equal((await login('ADMIN@wuwish.invalid', password)).status, 401);
  assert.equal((await login(changes.account, 'fixture')).headers.get('set-cookie'), null);
  const success = await login(changes.account, password);
  assert.equal(success.status, 200);
  const next = { cookie: success.headers.get('set-cookie').split(';')[0] };
  assert.equal((await (await get(next)).json()).account, changes.account);
});

test('alias-only does not reset the password and email admins may only change their password', async (t) => {
  const user = adminUser();
  const writes = [];
  api(t, (path, body, opts) => {
    if (path === '/auth/v1/token') return { access_token: 'fresh', user };
    if (opts.method === 'PUT') {
      writes.push(body);
      return { ...user, user_metadata: body.data };
    }
    return user;
  });
  assert.equal((await update({ newPassword: '' })).status, 200);
  assert.deepEqual(Object.keys(writes[0]), ['data']);
  assert.equal(writes[0].data.wuwish_login, changes.account);
  user.email = 'staff@example.org';
  assert.equal((await update()).status, 400);
  assert.equal((await update({ account: user.email })).status, 200);
  assert.equal(writes[1].data.wuwish_login, undefined);
  assert.equal(writes[1].password, changes.newPassword);
});

const inventory = compile('app/api/admin/product-stats/route');
test('inventory is admin only and makes one aggregate request without signing images', async (t) => {
  let granted = false;
  const stats = { total: 2, multiple: 1, categories: { disney: 2, animals: 1 } };
  const calls = api(t, (url, body, opts) => {
    if (url === '/auth/v1/user') return { app_metadata: { wuwish_admin: granted } };
    assert.equal(url, '/rest/v1/rpc/admin_product_stats');
    assert.equal(opts.headers.get('authorization'), 'Bearer old');
    assert.deepEqual(body, {});
    return stats;
  });
  const read = (headers) =>
    inventory.GET(request('admin/product-stats', 'GET', undefined, headers));
  assert.equal((await read()).status, 401);
  assert.equal((await read(cookie)).status, 403);
  assert.equal(calls.mock.callCount(), 1);
  granted = true;
  const result = await read(cookie);
  assert.deepEqual(await result.json(), stats);
  assert.match(result.headers.get('cache-control'), /no-store/);
  assert.equal(calls.mock.callCount(), 3);
});

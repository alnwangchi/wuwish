const { test } = require('node:test');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { measure, check, limit } = require('./budget.cjs');

test('homepage budget counts duplicate script paths once and ignores prefetch links', () => {
  const html = `
    <script src="/_next/static/chunks/main.js?dpl=abc"></script>
    <script async src="/_next/static/chunks/main.js"></script>
    <link rel="prefetch" as="image" href="/other.png">
    <link as="image" rel="preload" href="/logo.png">`;
  const result = measure(html, (name) => {
    assert.equal(name, 'static/chunks/main.js');
    return 'example';
  });
  assert.deepEqual(result, { scripts: 1, gzip: gzipSync('example').length, images: 1 });
  check(result);
});

test('missing build data, oversized JS and extra image preloads fail the check', () => {
  assert.throws(() => measure('<html></html>'), /No initial/);
  check({ gzip: limit, images: 1 });
  assert.throws(() => check({ gzip: limit + 1, images: 1 }), /exceeds/);
  assert.throws(() => check({ gzip: 1, images: 2 }), /preload/);
});

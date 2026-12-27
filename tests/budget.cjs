// Count each initial classic/module script once. Deferred route chunks are not initial JS.
const { readFileSync, appendFileSync } = require('node:fs');
const { join, resolve, sep } = require('node:path');
const { gzipSync } = require('node:zlib');

const limit = 280 * 1024;

function measure(html, read) {
  const files = new Set();
  for (const [, src] of html.matchAll(/<script\b[^>]*?\ssrc="([^"]+)"/gi)) {
    const pathname = src.split(/[?#]/)[0];
    if (pathname.startsWith('/_next/static/')) files.add(pathname.slice('/_next/'.length));
  }
  if (!files.size) throw new Error('No initial Next.js scripts found. Check the build format.');
  const gzip = [...files].reduce((sum, file) => sum + gzipSync(read(file)).length, 0);
  const images = (html.match(/<link\b(?=[^>]*\brel="preload")(?=[^>]*\bas="image")[^>]*>/gi) ?? [])
    .length;
  return { scripts: files.size, gzip, images };
}

function check({ gzip, images }) {
  if (gzip > limit) throw new Error(`Homepage JS exceeds budget by ${gzip - limit} bytes`);
  if (images > 1) throw new Error('More than one image preload on the homepage');
}

if (require.main === module) {
  const build = resolve(__dirname, '../.next');
  const html = readFileSync(join(build, 'server/app/index.html'), 'utf8');
  const result = measure(html, (file) => {
    const target = resolve(build, file);
    if (!target.startsWith(join(build, 'static') + sep)) throw new Error('Unexpected script path');
    return readFileSync(target);
  });
  const summary = `首頁初始 JS 共 ${result.scripts} 個檔案，gzip ${result.gzip} / ${limit} bytes，預載圖片 ${result.images} 張。`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
  check(result);
}

module.exports = { measure, check, limit };

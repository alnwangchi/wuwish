const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const bucket = 'https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/';
const card = 'a[href*="/product-rent/"] img[src*="/object/sign/"]';

async function loaded(page, selector) {
  const image = page.locator(selector).first();
  await image.waitFor({state:'visible'});
  await image.scrollIntoViewIfNeeded();
  await image.evaluate(el => el.decode());
  assert.ok((await image.getAttribute('src')).startsWith(bucket));
  return image;
}

async function browserCheck(origin) {
  const browser = await chromium.launch({ channel:'chrome' });
  try {
    for (const width of [1440,390]) {
      const page = await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(15000);
      const oldSources = new Set();
      page.on('request', req => {
        const url = new URL(req.url());
        if (url.port==='9527' || /firebase|firestore|wuwish\.com\.tw$/.test(url.hostname))
          oldSources.add(url.hostname);
      });
      await page.goto(origin + '/');
      await loaded(page,'img[src*="/object/public/wuwish-site/main_logo.png"]:visible');
      await loaded(page,'.slick-active img[src*="/object/sign/"]');
      await page.goto(origin + '/product-rent/disney');
      const item = await loaded(page,card);
      const href = await item.locator('..').getAttribute('href');
      await item.click();
      await page.waitForURL(origin + href);
      await loaded(page,'img[src*="/object/sign/"][width="460"]');
      await page.goto(origin + '/search?keyword=' + encodeURIComponent('公主'));
      await loaded(page,card);
      await page.goto(origin + '/dashboard/list');
      await page.waitForURL(origin + '/login');
      assert.equal(oldSources.size,0,'Unexpected legacy requests');
      console.log('Browser OK',width,'homepage, carousel, category, detail, search and admin redirect');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
module.exports = {browserCheck};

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

async function checkLayout(page) {
  const grid = page.locator('main section.container.grid');
  for (const [viewport, container, padding, columns] of [
    [390, 390, 16, 2],
    [640, 640, 16, 3],
    [768, 768, 24, 3],
    [1024, 960, 24, 5],
    [1440, 1080, 24, 5]
  ]) {
    await page.setViewportSize({ width: viewport, height: 900 });
    const actual = await grid.evaluate(el => {
      const style = getComputedStyle(el);
      return [el.offsetWidth, parseFloat(style.paddingLeft), style.gridTemplateColumns.split(' ').length];
    });
    assert.deepEqual(actual, [container, padding, columns], 'Homepage layout at ' + viewport);
  }
  console.log('Layout OK: 390, 640, 768, 1024, 1440');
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
      if (width === 1440) await checkLayout(page);
      await page.goto(origin + '/product-rent/disney');
      const item = await loaded(page,card);
      const href = await item.locator('..').getAttribute('href');
      await item.click();
      await page.waitForURL(origin + href);
      await loaded(page,'img[src*="/object/sign/"][width="460"]');
      await page.getByRole('button', {name:'搜尋服裝', exact:true}).click();
      const input = page.locator('section.fixed input[placeholder="輸入文字 搜尋服裝"]');
      await input.fill('公主');
      await input.press('Enter');
      await page.waitForURL(url => url.pathname === '/search' && url.searchParams.get('keyword') === '公主');
      await page.getByRole('button', {name:'搜尋服裝', exact:true}).waitFor();
      await loaded(page,card);
      await page.goto(origin + '/dashboard/list');
      await page.waitForURL(origin + '/login');
      await page.locator('form input[type="password"]').waitFor();
      assert.equal(oldSources.size,0,'Unexpected legacy requests');
      console.log('Browser OK',width,'homepage, carousel, category, detail, search and admin redirect');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
module.exports = {browserCheck};

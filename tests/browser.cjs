const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const bucket = 'https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/';
const card = 'a[href*="/product-rent/"] img[src*="/object/sign/"]';

async function loaded(page, selector) {
  const image = page.locator(selector).first();
  await image.waitFor({ state: 'visible' });
  await image.scrollIntoViewIfNeeded();
  await image.evaluate((el) => el.decode());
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
    const logo = page.locator('img[src*="/wuwish-site/main_logo.png"]').last();
    const width = await logo.evaluate((img) => img.getBoundingClientRect().width);
    assert.equal(width, Math.min(678, container - 2 * padding) / 2, 'Footer logo at ' + viewport);
    const actual = await grid.evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        el.offsetWidth,
        parseFloat(style.paddingLeft),
        style.gridTemplateColumns.split(' ').length
      ];
    });
    assert.deepEqual(actual, [container, padding, columns], 'Homepage layout at ' + viewport);
  }
  console.log('Layout OK: 390, 640, 768, 1024, 1440');
}

async function checkPagination(page) {
  const items = page.locator('.ant-pagination-item');
  await items.last().waitFor();
  assert.equal(await items.count(), 7);
  const second = page.locator('.ant-pagination-item-2');
  await second.hover();
  assert.ok(
    await items.evaluateAll((nodes) =>
      nodes.every((node) => getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)')
    ),
    'Page buttons stay transparent, including active and hovered numbers'
  );
  await second.click();
  await page.waitForURL((url) => url.searchParams.get('page') === '2');
  await page.locator('.ant-pagination-item-2.ant-pagination-item-active').waitFor();
}

// Isolated Chrome tests allow only the local build. Never forward fixtures or writes.
async function fixtures(page, origin, admin) {
  const writes = [];
  const image = bucket + 'sign/wuwish-rent-import/test.png?token=fixture';
  const product = {
    image_id: 'a'.repeat(32),
    image_path: image,
    info: { business_type: 'rent', category: 'disney', name: '測試服裝', title: '測試劇名' }
  };
  await page.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET') {
      writes.push(url.pathname);
      return route.abort();
    }
    if (url.href.startsWith(bucket)) {
      return route.fulfill({
        path: path.join(__dirname, '../src/assets/img/ball_icon.png'),
        contentType: 'image/png'
      });
    }
    if (url.origin !== origin) return route.abort();
    const endpoint = url.pathname;
    if (!endpoint.startsWith('/api/')) return route.continue();
    if (endpoint === '/api/session')
      return route.fulfill({
        status: admin ? 200 : 401,
        json: { authenticated: admin, account: 'admin', canRename: true }
      });
    if (endpoint === '/api/admin/product-stats')
      return route.fulfill({
        json: {
          total: 4485,
          multiple: 997,
          categories: { cartoonsanimations: 1023, disney: 776, halloween: 485 }
        }
      });
    if (endpoint === '/api/images/search')
      return route.fulfill({ json: { results: [product], total_count: admin ? 1 : 175 } });
    if (endpoint === '/api/images/' + product.image_id) return route.fulfill({ json: product });
    if (endpoint === '/api/banners')
      return route.fulfill({
        json: Array.from({ length: 7 }, (_, i) => ({
          key: 'banner-' + (i + 1),
          order: i + 1,
          image: image + '&slot=' + i
        }))
      });
    return route.abort();
  });
  return { writes, product };
}

async function checkDashboard(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(15000);
  const { writes, product } = await fixtures(page, origin, true);
  product.info.number = '0012';
  product.info.title = '';
  product.info.category = 'disney,disney';
  const updates = [];
  await page.route(origin + '/api/images/' + product.image_id, async (route) => {
    const req = route.request();
    if (req.method() !== 'PUT') return route.fallback();
    const data = await new Response(req.postDataBuffer(), {
      headers: { 'Content-Type': req.headers()['content-type'] }
    }).formData();
    updates.push(data);
    if (updates.length === 2) return route.fulfill({ status: 500, json: {} });
    if (data.has('name')) product.info.name = data.get('name');
    if (data.has('image')) product.image_path += '&version=' + updates.length;
    return route.fulfill({ json: {} });
  });
  await page.goto(origin + '/dashboard/list');
  const edit = page.getByRole('button', { name: /編\s*輯/ });
  const dialog = page.getByRole('dialog');
  const name = dialog.getByLabel('商品名稱');
  const save = dialog.getByRole('button', { name: '儲存變更' });
  const file = path.join(__dirname, '../src/assets/img/ball_icon.png');
  const preview = dialog.locator('img[src^="blob:"]');
  const dropZone = dialog.locator('label[for="product-image"]').last();
  async function chooseImage() {
    const chooser = page.waitForEvent('filechooser');
    await dropZone.click();
    await (await chooser).setFiles(file);
    await preview.evaluate((el) => el.decode());
  }
  await edit.click();
  assert.equal(await name.inputValue(), product.info.name);
  assert.ok(await save.isDisabled());
  await name.fill('放棄修改');
  await chooseImage();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await edit.click();
  assert.equal(await name.inputValue(), product.info.name);
  assert.equal(await preview.count(), 0);
  assert.ok(await save.isDisabled());
  await name.fill('測試修改');
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.deepEqual(Object.fromEntries(updates[0]), { name: '測試修改', business_type: 'rent' });

  await page.setViewportSize({ width: 768, height: 900 });
  await edit.click();
  assert.equal(await name.inputValue(), '測試修改');
  assert.equal(await dialog.getByLabel('編號').inputValue(), '0012');
  await chooseImage();
  await dialog.getByRole('button', { name: '還原原圖' }).click();
  assert.equal(await preview.count(), 0);
  assert.ok(await save.isDisabled());
  await chooseImage();
  await save.click();
  await dialog.getByText(/儲存失敗/).waitFor();
  await preview.waitFor();
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(updates.length, 3);
  assert.equal(updates[2].get('image').name, path.basename(file));
  assert.deepEqual([...updates[2].keys()], ['business_type', 'image']);

  await page.setViewportSize({ width: 390, height: 844 });
  await edit.click();
  assert.equal(await dialog.getByAltText('目前商品圖片').getAttribute('src'), product.image_path);
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  const dataTransfer = await page.evaluateHandle(
    (base64) => {
      const transfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      transfer.items.add(new File([bytes], 'dropped.png', { type: 'image/png' }));
      return transfer;
    },
    require('node:fs').readFileSync(file, 'base64')
  );
  await dropZone.dispatchEvent('dragover', { dataTransfer });
  await dropZone.dispatchEvent('drop', { dataTransfer });
  await dataTransfer.dispose();
  await preview.evaluate((el) => el.decode());
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(updates.length, 4);
  assert.equal(updates[3].get('image').name, 'dropped.png');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + '/dashboard/upload');
  await page.locator('form button[type=submit]').click();
  await page.getByText('名稱是必填欄位').waitFor();
  await page.locator('form input[type=file]').setInputFiles(file);
  await page.locator('img[src^="blob:"]').waitFor();
  await page.getByRole('button', { name: '移除圖片' }).click();
  assert.equal(await page.locator('img[src^="blob:"]').count(), 0);
  await page.locator('form input[type=file]').setInputFiles({
    name: path.basename(file),
    mimeType: 'image/png',
    buffer: require('node:fs').readFileSync(file)
  });
  await page.getByRole('button', { name: '查看全部 25 個分類' }).click();
  await dialog.getByRole('searchbox').fill('動漫');
  await dialog.getByText('1,023').first().waitFor();
  assert.equal(await dialog.locator('tbody tr').count(), 1);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  const category = page.locator('form').getByRole('combobox');
  await category.click();
  await category.fill('Disney');
  await page
    .locator('.ant-select-dropdown')
    .getByText('Disney', { exact: true })
    .filter({ visible: true })
    .click();
  await page.locator('form').getByText('Disney', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByPlaceholder('例：孫悟空').fill('測試商品');
  await page.getByPlaceholder('例：七龍珠').fill('測試劇名');
  await page.getByPlaceholder('例：B2201').fill('0012');
  let uploaded = 0;
  await page.route(origin + '/api/images/upload', async (route) => {
    const req = route.request();
    const data = await new Response(req.postDataBuffer(), {
      headers: { 'Content-Type': req.headers()['content-type'] }
    }).formData();
    assert.equal(data.get('number'), '0012');
    assert.equal(data.get('category'), 'disney');
    assert.equal(data.get('name'), '測試商品');
    assert.ok(data.get('image').size > 0);
    uploaded++;
    return route.fulfill({ status: uploaded === 1 ? 500 : 200, json: {} });
  });
  await page.route(origin + '/api/admin/product-stats', (route) =>
    route.fulfill({ json: { total: 4486, multiple: 997, categories: { disney: 777 } } })
  );
  const submit = page.getByRole('button', { name: '上傳並上架' });
  await submit.click();
  await page.getByText(/上傳失敗/).waitFor();
  await page.locator('img[src^="blob:"]').waitFor();
  await submit.click();
  await page.getByText('「測試商品」已上架。').waitFor();
  await page.getByText('4,486', { exact: true }).waitFor();
  assert.equal(await page.locator('img[src^="blob:"]').count(), 0);
  assert.equal(await page.getByPlaceholder('例：B2201').inputValue(), '0012');
  await page.getByRole('button', { name: '清空表單' }).click();
  assert.equal(await page.getByPlaceholder('例：B2201').inputValue(), '');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '查看全部 25 個分類' }).click();
  await dialog.getByRole('combobox').selectOption('low');
  assert.equal(await dialog.locator('tbody tr').count(), 25);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + '/dashboard/banner');
  await page.locator('tr[data-row-key="banner-7"]').waitFor();
  assert.equal(await page.locator('tr[data-row-key]').count(), 7);
  assert.deepEqual(writes, []);
  console.log(
    'CMS OK: cancel and reopen, file previews, form validation and 7 banner rows with isolated fixtures'
  );
  await page.close();
}

async function checkAccount(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const { writes } = await fixtures(page, origin, true);
  const submitted = [];
  await page.route(origin + '/api/session', (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    submitted.push(route.request().postDataJSON());
    return route.fulfill({
      status: submitted.length === 1 ? 403 : 200,
      json: { authenticated: false }
    });
  });
  await page.goto(origin + '/dashboard/list');
  await page.getByRole('button', { name: '帳號設定' }).click();
  const modal = page.getByRole('dialog');
  const account = modal.locator('#account');
  assert.equal(await account.inputValue(), 'admin');
  await account.fill('new_store');
  await modal.locator('#currentPassword').fill('old fixture');
  await modal.locator('#newPassword').fill('new fixture pass');
  await modal.locator('#confirmation').fill('different');
  const save = modal.getByRole('button', { name: '儲存並重新登入' });
  await save.click();
  await modal.getByText('兩次輸入的新密碼不一致。').waitFor();
  assert.equal(submitted.length, 0);
  await modal.locator('#confirmation').fill('new fixture pass');
  await save.click();
  await modal.getByText(/目前密碼不正確/).waitFor();
  assert.deepEqual(submitted[0], {
    account: 'new_store',
    currentPassword: 'old fixture',
    newPassword: 'new fixture pass'
  });
  await modal.locator('#currentPassword').fill('correct fixture');
  await save.click();
  await page.waitForURL(origin + '/login?updated=1');
  await page.getByText('帳號設定已更新，請重新登入。').waitFor();
  assert.equal(submitted.length, 2);
  assert.deepEqual(writes, []);
  await page.close();
  console.log('CMS account settings OK: validation, failed reauth, update and re-login prompt');
}

async function browserCheck(origin, isolated = false) {
  if (isolated && new URL(origin).hostname !== '127.0.0.1')
    throw Error('Fixtures require loopback');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    if (isolated) {
      await checkDashboard(browser, origin);
      await checkAccount(browser, origin);
    }
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(15000);
      const { writes } = isolated ? await fixtures(page, origin, false) : { writes: [] };
      const oldSources = new Set();
      page.on('request', (req) => {
        const url = new URL(req.url());
        if (url.port === '9527' || /firebase|firestore|wuwish\.com\.tw$/.test(url.hostname))
          oldSources.add(url.hostname);
      });
      await page.goto(origin + '/');
      await loaded(page, 'img[src*="/object/public/wuwish-site/main_logo.png"]:visible');
      await loaded(page, '.slick-active img[src*="/object/sign/"]');
      if (width === 1440) {
        await checkLayout(page);
        const mounted = await page
          .locator('.slick-track img[src*="/object/sign/"]')
          .evaluateAll((images) => new Set(images.map((image) => image.src)).size);
        assert.ok(
          mounted > 0 && mounted <= 3,
          'Only the active banner and its neighbors are needed'
        );
        await page.locator('.slick-dots li').nth(3).click();
        await loaded(page, '.slick-current[data-index="3"] img[src*="/object/sign/"]');
        console.log('Carousel OK: bounded images and direct jump to slide 4');
      }
      await page.goto(origin + '/product-rent/disney');
      const item = await loaded(page, card);
      if (isolated) await checkPagination(page);
      const href = await item.locator('..').getAttribute('href');
      await item.click();
      await page.waitForURL(origin + href);
      const detailImage = await loaded(page, 'img[src*="/object/sign/"][width="460"]');
      assert.doesNotMatch(await detailImage.getAttribute('alt'), /undefined類別/);
      await page.getByRole('button', { name: '搜尋服裝', exact: true }).click();
      const input = page.locator('section.fixed input[placeholder="輸入文字 搜尋服裝"]');
      await input.fill('公主');
      if (width === 390) {
        await input.press('Enter');
      } else {
        await page.locator('section.fixed button[aria-label="送出搜尋"]').click();
      }
      await page.waitForURL(
        (url) => url.pathname === '/search' && url.searchParams.get('keyword') === '公主'
      );
      await page.getByRole('button', { name: '搜尋服裝', exact: true }).waitFor();
      await loaded(page, card);
      if (isolated) await checkPagination(page);
      await page.goto(origin + '/dashboard/list');
      await page.waitForURL(origin + '/login');
      await page.locator('form input[type="password"]').waitFor();
      assert.deepEqual(writes, []);
      assert.equal(oldSources.size, 0, 'Unexpected legacy requests');
      console.log(
        'Browser OK',
        width,
        'homepage, carousel, category, detail, search and admin redirect'
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
module.exports = { browserCheck };

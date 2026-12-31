const { before, after, beforeEach, afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const db = new PGlite();
const groupId = 'C' + 'a'.repeat(32);
const groupName = 'test';
const template = '{month}月測試';
const claim = async (time) =>
  (
    await db.query('select public.line_monthly_claim($1,$2,$3,$4) as item', [
      groupId,
      groupName,
      template,
      time
    ])
  ).rows[0].item;
const finish = async (item, outcome, time) =>
  (
    await db.query('select public.line_monthly_finish($1,$2,$3,$4,$5,$6) as ok', [
      item.period,
      item.lease_token,
      outcome,
      'fake-request',
      'test-error',
      time
    ])
  ).rows[0].ok;
const enable = () =>
  db.exec(
    "update wuwish_notify.settings set enabled=true, first_period='2027-01-01' where singleton"
  );

before(async () => {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(
    fs.readFileSync(
      path.join(__dirname, '../supabase/migrations/202612310001_line_monthly_notification.sql'),
      'utf8'
    )
  );
});
after(() => db.close());
beforeEach(() => db.exec('begin'));
afterEach(() => db.exec('rollback'));

test('disabled, before month-end, and after acceptance never claim an extra send', async () => {
  assert.equal(await claim('2027-01-31T10:00:00+08:00'), null);
  await enable();
  assert.equal(await claim('2027-01-31T09:59:59+08:00'), null);
  const first = await claim('2027-01-31T10:00:00+08:00');
  assert.equal(first.period, '2027-01-01');
  assert.equal(first.message, '1月測試');
  assert.equal(await claim('2027-01-31T10:01:00+08:00'), null);
  assert.equal(await finish(first, 'accepted', '2027-01-31T10:01:00+08:00'), true);
  assert.equal(await claim('2027-02-01T10:00:00+08:00'), null);
  const feb = await claim('2027-02-28T10:00:00+08:00');
  assert.equal(feb.message, '2月測試');
});

test('uncertain retry uses identical key and prior period across month boundary', async () => {
  await enable();
  const first = await claim('2027-01-31T10:00:03+08:00');
  await finish(first, 'uncertain', '2027-01-31T10:00:10+08:00');
  assert.equal(await claim('2027-01-31T13:59:59+08:00'), null);
  const retry = await claim('2027-01-31T14:00:00+08:00');
  assert.equal(retry.retry_key, first.retry_key);
  assert.notEqual(retry.lease_token, first.lease_token);
  assert.equal(await finish(first, 'accepted', '2027-01-31T14:00:01+08:00'), false);
  await finish(retry, 'uncertain', '2027-01-31T14:00:05+08:00');
  const nextMonth = await claim('2027-02-01T02:00:00+08:00');
  assert.equal(nextMonth.period, '2027-01-01');
  assert.equal(nextMonth.retry_key, first.retry_key);
});

test('expired ambiguous send requires review, but only definite rejections permit key rotation', async () => {
  await enable();
  const first = await claim('2027-01-31T10:00:00+08:00');
  // Simulate crashed worker: no finish.
  const retry = await claim('2027-01-31T14:00:00+08:00');
  assert.equal(retry.retry_key, first.retry_key);
  await finish(retry, 'rejected', '2027-01-31T14:00:01+08:00');
  assert.equal(await claim('2027-02-01T10:00:00+08:00'), null);
  assert.equal((await db.query('select public.line_monthly_needs_review() as n')).rows[0].n, 1);
  await db.exec('delete from wuwish_notify.outbox');
  const rejected = await claim('2027-01-31T10:00:00+08:00');
  await finish(rejected, 'rejected', '2027-01-31T10:00:01+08:00');
  const rotated = await claim('2027-02-01T10:00:00+08:00');
  assert.notEqual(rotated.retry_key, rejected.retry_key);
});

test('unprivileged roles cannot claim, register candidates or read private outbox', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec('savepoint denied');
    await db.exec('set local role ' + role);
    await assert.rejects(claim('2027-01-31T10:00:00+08:00'), { code: '42501' });
    await db.exec('rollback to denied');
    await db.exec('set local role ' + role);
    await assert.rejects(db.query('select * from wuwish_notify.outbox'), { code: '42501' });
    await db.exec('rollback to denied');
  }
});

test('leap day and calendar cutoff use Taipei local time, not UTC', async () => {
  await db.exec(
    "update wuwish_notify.settings set enabled=true, first_period='2028-02-01' where singleton"
  );
  assert.equal(await claim('2028-02-29T01:59:59Z'), null);
  const feb = await claim('2028-02-29T02:00:00Z');
  assert.equal(feb.period, '2028-02-01');
  assert.equal(feb.message, '2月測試');
});

test('backlog claims old month before new month without rewriting snapshot', async () => {
  await enable();
  const jan = await claim('2027-01-31T10:00:00+08:00');
  await finish(jan, 'rejected', '2027-01-31T10:00:01+08:00');
  const later = (
    await db.query('select public.line_monthly_claim($1,$2,$3,$4) as item', [
      groupId,
      groupName,
      'changed {month}',
      '2027-02-28T10:00:00+08:00'
    ])
  ).rows[0].item;
  assert.equal(later.period, '2027-01-01');
  assert.equal(later.message, '1月測試');
  await finish(later, 'accepted', '2027-02-28T10:00:01+08:00');
  const feb = await claim('2027-02-28T10:00:02+08:00');
  assert.equal(feb.period, '2027-02-01');
  assert.equal(feb.message, '2月測試');
});

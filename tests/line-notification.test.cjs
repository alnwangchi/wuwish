const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');

const api = import('../supabase/functions/_shared/line-notification.mjs');
const groupId = 'C' + 'a'.repeat(32);
const groupName = 'test group';
const config = { groupId, groupName };
const item = {
  group_id: groupId,
  group_name: groupName,
  retry_key: '11111111-1111-4111-8111-111111111111',
  message: '12月測試'
};

function mock(status, headers = {}, summary = config) {
  const calls = [];
  return {
    calls,
    fetcher: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith('/summary')) return Response.json(summary);
      return new Response(null, { status, headers });
    }
  };
}

test('same saved destination and retry key are used for push, accepted only on LINE 200', async () => {
  const { attempt } = await api;
  const { calls, fetcher } = mock(200, { 'x-line-request-id': 'req-1' });
  assert.deepEqual(await attempt(fetcher, 'fake', config, item), {
    outcome: 'accepted',
    requestId: 'req-1'
  });
  assert.equal(calls[1].init.headers['X-Line-Retry-Key'], item.retry_key);
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    to: groupId,
    messages: [{ type: 'text', text: item.message }]
  });
});

test('wrong name, group ID or changed configuration never pushes', async () => {
  const { attempt } = await api;
  const wrong = mock(200, {}, { ...config, groupName: 'other' });
  assert.equal((await attempt(wrong.fetcher, 'fake', config, item)).outcome, 'rejected');
  assert.equal(wrong.calls.length, 1);
  const other = mock(200);
  assert.equal(
    (await attempt(other.fetcher, 'fake', { ...config, groupId: 'C' + 'b'.repeat(32) }, item))
      .outcome,
    'rejected'
  );
  assert.equal(other.calls.length, 0);
});

test('retry handles accepted conflict, known rejection and uncertain failures distinctly', async () => {
  const { attempt } = await api;
  const cases = [
    [409, { 'x-line-accepted-request-id': 'original' }, 'accepted'],
    [409, {}, 'uncertain'],
    [429, {}, 'rejected'],
    [401, {}, 'rejected'],
    [503, {}, 'uncertain']
  ];
  for (const [status, headers, expected] of cases) {
    const { fetcher } = mock(status, headers);
    assert.equal((await attempt(fetcher, 'fake', config, item)).outcome, expected);
  }
  const fetcher = async (url) => {
    if (url.endsWith('/summary')) return Response.json(config);
    throw new Error('connection lost');
  };
  assert.equal((await attempt(fetcher, 'fake', config, item)).outcome, 'uncertain');
});

test('webhook accepts only signatures over original bytes and discovers join events only', async () => {
  const { verifySignature, joinedGroups } = await api;
  const payload = {
    events: [
      { type: 'join', source: { type: 'group', groupId } },
      { type: 'join', source: { type: 'group', groupId } },
      { type: 'message', source: { type: 'group', groupId: 'C' + 'b'.repeat(32) } },
      { type: 'join', source: { type: 'room', roomId: 'not-target' } }
    ]
  };
  const raw = Buffer.from(JSON.stringify(payload));
  const secret = 'fake-test-channel-secret';
  const signature = createHmac('sha256', secret).update(raw).digest('base64');
  assert.equal(await verifySignature(raw, signature, secret), true);
  assert.equal(
    await verifySignature(Buffer.concat([raw, Buffer.from(' ')]), signature, secret),
    false
  );
  assert.equal(await verifySignature(raw, 'invalid', secret), false);
  assert.deepEqual(joinedGroups(payload), [groupId]);
});

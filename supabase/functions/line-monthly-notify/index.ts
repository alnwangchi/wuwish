import { attempt, validGroupId } from '../_shared/line-notification.mjs';
import { rpc } from '../_shared/rpc.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const secret = Deno.env.get('LINE_CRON_SECRET');
  if (!secret || secret.length < 32 || request.headers.get('x-cron-secret') !== secret) {
    return new Response(null, { status: 401 });
  }
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  const groupId = Deno.env.get('LINE_GROUP_ID');
  const groupName = Deno.env.get('LINE_EXPECTED_GROUP_NAME');
  const template = Deno.env.get('LINE_MONTHLY_MESSAGE_TEMPLATE');
  if (!token || !validGroupId(groupId) || !groupName || !template?.includes('{month}')) {
    return Response.json({ error: 'configuration_missing' }, { status: 503 });
  }
  const results: Array<{ period: string; status: string }> = [];
  try {
    // One bounded pass. The existing four-hour cron will handle the rest.
    for (let i = 0; i < 3; i++) {
      const item = await rpc('line_monthly_claim', {
        p_group_id: groupId,
        p_group_name: groupName,
        p_template: template
      });
      if (!item) break;
      const result = await attempt(fetch, token, { groupId, groupName }, item);
      const recorded = await rpc('line_monthly_finish', {
        p_period: item.period,
        p_lease_token: item.lease_token,
        p_outcome: result.outcome,
        p_request_id: result.requestId ?? null,
        p_error: result.error ?? null
      });
      if (recorded !== true) throw new Error('claim_lost');
      results.push({ period: item.period, status: result.outcome });
    }
    const review = await rpc('line_monthly_needs_review');
    const failed = review > 0 || results.some(({ status }) => status !== 'accepted');
    const report = { results, review };
    // Log statuses only (no IDs, tokens, message text, names, or raw API bodies).
    if (failed) console.error('line_monthly_pending', JSON.stringify(report));
    return Response.json(report, { status: failed ? 503 : 200 });
  } catch {
    console.error('line_monthly_worker_failed');
    return Response.json({ error: 'worker_failed', results }, { status: 503 });
  }
});

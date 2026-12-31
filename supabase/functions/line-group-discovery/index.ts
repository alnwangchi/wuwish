import { groupMatches, joinedGroups, verifySignature } from '../_shared/line-notification.mjs';
import { rpc } from '../_shared/rpc.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const secret = Deno.env.get('LINE_CHANNEL_SECRET');
  if (!secret) return new Response(null, { status: 503 });
  const bytes = await request.arrayBuffer();
  if (!(await verifySignature(bytes, request.headers.get('x-line-signature'), secret))) {
    return new Response(null, { status: 401 });
  }
  // Ignore all messages and never store chat content or user IDs.
  if (Deno.env.get('LINE_DISCOVERY_ENABLED') !== 'true') return new Response(null, { status: 200 });
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  const groupName = Deno.env.get('LINE_EXPECTED_GROUP_NAME');
  if (!token || !groupName) return new Response(null, { status: 503 });
  try {
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    for (const groupId of joinedGroups(payload)) {
      if (await groupMatches(fetch, token, groupId, groupName)) {
        await rpc('line_monthly_register_candidate', {
          p_group_id: groupId,
          p_group_name: groupName
        });
      }
    }
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
});
